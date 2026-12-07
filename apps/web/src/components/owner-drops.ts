import { z } from 'zod';
import { API_BASE } from '../lib/api';
import { activeDrop, activeDropSchema, dropExpiry, type ActiveDrop } from '../lib/business-drops';

export const dropInputSchema = z.object({
  title: z.string().trim().min(4).max(90),
  description: z.string().trim().max(240).optional(),
  durationHours: z.union([z.literal(24), z.literal(48)]),
});
export type DropInput = z.infer<typeof dropInputSchema>;
const feedDropSchema = activeDropSchema.extend({ business_id: z.string(), created_at: z.string() });
export type OwnerDrop = z.infer<typeof feedDropSchema>;

export function selectOwnerDrop(rows: OwnerDrop[], businessId: string, now = Date.now()): ActiveDrop | null {
  return rows.filter((row) => row.business_id === businessId && activeDrop({ active_drop: row }, now))
    .sort((a, b) => ((dropExpiry(b.created_at) ?? 0) - (dropExpiry(a.created_at) ?? 0))
      || b.id.localeCompare(a.id))[0] ?? null;
}

async function dropRequest(path: string, init: RequestInit, send: typeof fetch) {
  const response = await send(`${API_BASE}${path}`, {
    ...init, cache: 'no-store', credentials: 'omit',
    headers: { Accept: 'application/json', ...init.headers },
  });
  const body: unknown = await response.json().catch(() => null);
  const envelope = z.object({ success: z.boolean(), data: z.unknown().optional() }).safeParse(body);
  if (!response.ok || !envelope.success || !envelope.data.success) {
    throw new Error(response.status === 401 ? 'Tu sesión venció. Inicia sesión de nuevo.'
      : 'No fue posible actualizar el Drop. Reintenta para comprobar el estado actual.');
  }
  return envelope.data.data;
}

export async function fetchOwnerDrop(businessId: string, signal: AbortSignal, send: typeof fetch = fetch) {
  const data = await dropRequest('/drops', { signal }, send);
  return selectOwnerDrop(z.array(feedDropSchema).parse(data), businessId);
}

export async function createOwnerDrop(businessId: string, token: string, input: DropInput, signal: AbortSignal, send: typeof fetch = fetch) {
  if (!token) throw new Error('Inicia sesión de nuevo.');
  const data = await dropRequest(`/businesses/${encodeURIComponent(businessId)}/drops`, {
    method: 'POST', signal, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(dropInputSchema.parse(input)),
  }, send);
  const drop = feedDropSchema.parse(data);
  if (drop.business_id !== businessId) throw new Error('La respuesta no corresponde a tu emprendimiento.');
  return drop;
}

export async function endOwnerDrop(businessId: string, dropId: string, token: string, signal: AbortSignal, send: typeof fetch = fetch) {
  if (!token) throw new Error('Inicia sesión de nuevo.');
  const data = await dropRequest(`/businesses/${encodeURIComponent(businessId)}/drops/${encodeURIComponent(dropId)}`, {
    method: 'DELETE', signal, headers: { Authorization: `Bearer ${token}` },
  }, send);
  if (z.object({ id: z.string() }).parse(data).id !== dropId) throw new Error('El Drop no corresponde a la solicitud.');
}

export interface OwnerDropsState {
  drop: ActiveDrop | null;
  known: boolean;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

/** Each instance belongs to exactly one business/session; generations guard even ignored aborts. */
export function createOwnerDropsController(
  businessId: string, token: string, approved: boolean,
  publish: (state: OwnerDropsState) => void,
  transport = { fetch: fetchOwnerDrop, create: createOwnerDrop, end: endOwnerDrop },
  changed: () => void = () => {},
) {
  let state: OwnerDropsState = { drop: null, known: false, loading: approved, busy: false, error: null };
  let generation = 0;
  let disposed = false;
  let abort: AbortController | undefined;
  const listeners = new Set<() => void>();
  const emit = (patch: Partial<OwnerDropsState>) => {
    state = { ...state, ...patch };
    if (!disposed) {
      publish({ ...state });
      listeners.forEach((listener) => listener());
    }
  };
  const begin = () => {
    generation++;
    abort?.abort();
    abort = new AbortController();
    return { version: generation, signal: abort.signal };
  };
  const current = (version: number) => !disposed && version === generation;
  const refresh = async () => {
    if (disposed || state.busy || !approved) return;
    const { version, signal } = begin();
    emit({ loading: true, error: null });
    try {
      const drop = await transport.fetch(businessId, signal);
      if (current(version)) emit({ drop, known: true });
    } catch (error) {
      if (current(version)) emit({ error: error instanceof Error ? error.message : 'No se pudo consultar el Drop.' });
    } finally {
      if (current(version)) emit({ loading: false });
    }
  };
  const mutate = async (input?: DropInput) => {
    if (disposed || state.busy) return;
    const previous = state.drop;
    if (!input && !previous) return;
    const { version, signal } = begin();
    emit({ busy: true, loading: false, error: null });
    try {
      const drop = input ? await transport.create(businessId, token, input, signal)
        : (await transport.end(businessId, previous!.id, token, signal), null);
      if (current(version)) {
        emit({ drop, known: true, busy: false });
        changed();
        // Reconcile approved public state without relying on router.refresh/useState resets.
        void refresh();
      }
    } catch (error) {
      if (current(version)) emit({ busy: false, error: error instanceof Error ? error.message : 'No se pudo actualizar el Drop.' });
    }
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    start() {
      disposed = false;
      generation++;
      abort?.abort();
      emit({ busy: false, loading: approved });
      return refresh();
    },
    refresh, create: (input: DropInput) => mutate(input), end: () => mutate(),
    dispose() { disposed = true; generation++; abort?.abort(); },
  };
}
