export interface FavoritesState {
  favoriteIds: Set<string>;
  pendingIds: Set<string>;
  uncertainIds: Set<string>;
  loading: boolean;
  error: string | null;
}

export const emptyFavorites = (): FavoritesState => ({
  favoriteIds: new Set(), pendingIds: new Set(), uncertainIds: new Set(),
  loading: false, error: null,
});

type FavoritesAuth = Pick<AuthContextType, 'user' | 'token' | 'isLoading' | 'isAuthenticated' | 'getLogoutPhase'>;
export function favoritesSessionKey(auth: FavoritesAuth): string {
  return auth.isAuthenticated && !auth.isLoading && auth.user && auth.token
    ? JSON.stringify([auth.user.id, auth.token]) : '';
}

export function ownsFavoritesSession(auth: FavoritesAuth, key: string): boolean {
  return Boolean(key && favoritesSessionKey(auth) === key && auth.getLogoutPhase() === 'idle');
}

export function visibleFavorites(key: string, published: { key: string; state: FavoritesState }): FavoritesState {
  return published.key === key ? published.state : { ...emptyFavorites(), loading: Boolean(key) };
}

/** One session owner; GET revisions protect both pending and completed mutations. */
export function createFavoritesOperations(options: {
  apiBase: string;
  token: string;
  isCurrent(): boolean;
  publish(state: FavoritesState): void;
  send: typeof fetch;
}) {
  let state = emptyFavorites();
  let active = false;
  let generation = 0;
  let readRevision = 0;
  let readAbort: AbortController | undefined;
  const requests = new Map<string, { promise: Promise<void>; abort: AbortController }>();
  const revisions = new Map<string, number>();
  const owns = (owner: number) => active && generation === owner && options.isCurrent();
  const emit = (patch: Partial<FavoritesState>) => {
    state = { ...state, ...patch };
    options.publish(state);
  };
  const bump = (id: string) => revisions.set(id, (revisions.get(id) ?? 0) + 1);
  const membership = (id: string, saved: boolean) => {
    const ids = new Set(state.favoriteIds);
    if (saved) ids.add(id); else ids.delete(id);
    return ids;
  };
  async function request(path: string, signal: AbortSignal, method = 'GET'): Promise<unknown> {
    const response = await options.send(`${options.apiBase}/favorites${path}`, {
      method, signal, cache: 'no-store',
      headers: { Authorization: `Bearer ${options.token}`, Accept: 'application/json' },
    });
    const body: unknown = await response.json();
    if (!response.ok) throw new Error('Favorites request failed');
    return body;
  }
  const dataOf = (body: unknown): Record<string, unknown> => {
    if (!body || typeof body !== 'object' || !('success' in body) || body.success !== true
      || !('data' in body) || !body.data || typeof body.data !== 'object') {
      throw new Error('Invalid favorites response');
    }
    return body.data as Record<string, unknown>;
  };

  async function load(preserveError = false) {
    const owner = generation;
    if (!owns(owner)) return;
    const read = ++readRevision;
    readAbort?.abort();
    const controller = new AbortController();
    readAbort = controller;
    const before = new Map(revisions);
    emit({ loading: true, ...(preserveError ? {} : { error: null }) });
    try {
      const data = dataOf(await request('', controller.signal));
      if (!Array.isArray(data.ids) || !data.ids.every((id) => typeof id === 'string' && id.length > 0)
        || !Number.isInteger(data.count) || data.count !== data.ids.length) {
        throw new Error('Invalid favorites list');
      }
      if (!owns(owner) || read !== readRevision) return;
      const ids = new Set<string>(data.ids);
      const uncertain = new Set(state.uncertainIds);
      for (const id of new Set([...revisions.keys(), ...state.favoriteIds, ...ids])) {
        if (requests.has(id) || (revisions.get(id) ?? 0) !== (before.get(id) ?? 0)) {
          if (state.favoriteIds.has(id)) ids.add(id); else ids.delete(id);
        } else uncertain.delete(id);
      }
      emit({ favoriteIds: ids, uncertainIds: uncertain, loading: false });
    } catch {
      if (owns(owner) && read === readRevision) emit({
        loading: false, error: 'No se pudieron consultar tus guardados. Reintenta la consulta.',
      });
    }
  }

  function toggle(id: string): Promise<void> {
    const owner = generation;
    if (!owns(owner) || !id || state.uncertainIds.has(id)) return Promise.resolve();
    const existing = requests.get(id);
    if (existing) return existing.promise;
    const previous = state.favoriteIds.has(id);
    const controller = new AbortController();
    bump(id);
    // Register before publishing or sending: reentrant calls must share this operation.
    const promise = Promise.resolve().then(async () => {
      if (!owns(owner)) return;
      try {
        const data = dataOf(await request(`/${encodeURIComponent(id)}/toggle`, controller.signal, 'POST'));
        if (data.business_id !== id || typeof data.is_favorite !== 'boolean') {
          throw new Error('Invalid favorite mutation');
        }
        if (!owns(owner)) return;
        bump(id);
        emit({ favoriteIds: membership(id, data.is_favorite) });
      } catch {
        if (!owns(owner)) return;
        bump(id);
        emit({
          favoriteIds: membership(id, previous),
          uncertainIds: new Set([...state.uncertainIds, id]),
          error: 'No se pudo actualizar el guardado. Consultaremos el estado antes de reintentar.',
        });
      } finally {
        if (generation === owner) requests.delete(id);
        if (owns(owner)) {
          emit({ pendingIds: new Set(requests.keys()) });
          // A failed POST may have committed remotely. Only GET may reconcile it.
          if (state.uncertainIds.has(id)) await load(true);
        }
      }
    });
    requests.set(id, { promise, abort: controller });
    emit({ favoriteIds: membership(id, !previous), pendingIds: new Set(requests.keys()), error: null });
    return promise;
  }
  function dispose() {
    active = false;
    generation++;
    readRevision++;
    readAbort?.abort();
    for (const request of requests.values()) request.abort.abort();
    requests.clear();
    revisions.clear();
  }
  return {
    start() { dispose(); active = true; state = emptyFavorites(); return load(); },
    load, toggle, dispose,
    snapshot: () => state,
  };
}
import type { AuthContextType } from '../types/auth';
