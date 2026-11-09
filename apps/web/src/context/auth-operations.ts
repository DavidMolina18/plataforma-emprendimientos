import type { AuthContextType, UserProfile } from '../types/auth';

export const AUTH_TIMEOUT_MS = 8_000;
export const LOGOUT_DELAY_MS = 600;
const TOKEN_KEY = 'plataforma_token';
type AuthUpdate = Partial<Pick<AuthContextType, 'user' | 'token' | 'isLoading'>>;
type Operation = { controller: AbortController };
type AuthReply = { success?: boolean; message?: string; error?: string; data?: { user?: unknown; accessToken?: unknown } };

function isUser(value: unknown): value is UserProfile {
  if (!value || typeof value !== 'object') return false;
  const user = value as Partial<UserProfile>;
  return typeof user.id === 'string' && !!user.id && typeof user.name === 'string' &&
    typeof user.email === 'string' && (user.role === 'USER' || user.role === 'ADMIN');
}

// One owner for restore/login/register; React only supplies state setters and lifecycle cleanup.
export function createAuthOperations(options: {
  apiBase: string;
  update: (update: AuthUpdate) => void;
  storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  fetch: typeof fetch;
  timeoutMs?: number;
}) {
  let current: Operation | null = null;
  let active = true;
  let logoutPhase: ReturnType<AuthContextType['getLogoutPhase']> = 'idle';
  let pendingLogout: { promise: Promise<void>; cancel: () => void } | null = null;
  const owns = (op: Operation) => active && current === op && !op.controller.signal.aborted;
  const cancel = () => {
    const previous = current;
    current = null;
    previous?.controller.abort();
  };
  const start = () => {
    pendingLogout?.cancel();
    logoutPhase = 'idle';
    cancel();
    const op = { controller: new AbortController() };
    current = op;
    if (active) options.update({ isLoading: true });
    return op;
  };
  const storage = <T,>(action: (value: ReturnType<typeof options.storage>) => T): T | undefined => {
    try { return action(options.storage()); } catch { return undefined; }
  };
  const finish = (op: Operation) => {
    if (owns(op)) options.update({ isLoading: false });
  };

  async function request(op: Operation, path: string, init?: RequestInit) {
    if (!owns(op)) throw new Error('Cancelled auth operation');
    const controller = new AbortController();
    const abort = () => controller.abort();
    op.controller.signal.addEventListener('abort', abort, { once: true });
    let rejectAbort: () => void = () => {};
    const cancelled = new Promise<never>((_, reject) => {
      rejectAbort = () => reject(new Error('Auth request cancelled or timed out'));
      controller.signal.addEventListener('abort', rejectAbort, { once: true });
    });
    // The deadline includes JSON consumption, even when a reader ignores AbortSignal.
    const timer = setTimeout(abort, options.timeoutMs ?? AUTH_TIMEOUT_MS);
    try {
      return await Promise.race([
        (async () => {
          const response = await options.fetch(`${options.apiBase}${path}`, {
            ...init, signal: controller.signal, cache: 'no-store',
          });
          const json: AuthReply = await response.json();
          if (!json || typeof json !== 'object') throw new Error('Invalid auth response');
          return { response, json };
        })(),
        cancelled,
      ]);
    } finally {
      clearTimeout(timer);
      op.controller.signal.removeEventListener('abort', abort);
      controller.signal.removeEventListener('abort', rejectAbort);
    }
  }

  async function restore() {
    active = true; // Effect setup after Strict Mode cleanup starts a fresh owner.
    const op = start();
    try {
      const token = storage((value) => value.getItem(TOKEN_KEY));
      if (!token) return;
      const { response, json } = await request(op, '/auth/me', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!owns(op)) return;
      if (response.ok && json.success === true && isUser(json.data?.user)) {
        options.update({ token, user: json.data.user });
      } else {
        // Profile lookup failures also use 401 in this API: status alone is inconclusive.
        if (response.status === 401 && (json.error ?? json.message) === 'Invalid or expired token') {
          storage((value) => value.removeItem(TOKEN_KEY));
        }
        options.update({ token: null, user: null });
      }
    } catch {
      if (owns(op)) options.update({ token: null, user: null });
      // Transient/invalid-body/storage failures do not destroy a potentially valid token.
    } finally {
      finish(op);
    }
  }

  async function authenticate(op: Operation, email: string, password: string) {
    const { response, json } = await request(op, '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!owns(op)) return { success: false, error: 'Operación de autenticación cancelada.' };
    if (!response.ok || !json.success) {
      return { success: false, error: typeof json.message === 'string' ? json.message : 'Correo electrónico o contraseña incorrectos.' };
    }
    const token = json.data?.accessToken;
    const user = json.data?.user;
    if (typeof token !== 'string' || !token || !isUser(user)) {
      return { success: false, error: 'Respuesta inválida del servidor.' };
    }
    // Policy: successful validation permits a session-only login when persistence is blocked.
    // Do not leave a previous account's stored token behind if replacement fails.
    const persisted = storage((value) => { value.setItem(TOKEN_KEY, token); return true; });
    if (!persisted) storage((value) => value.removeItem(TOKEN_KEY));
    options.update({ token, user });
    return { success: true };
  }

  const login: AuthContextType['login'] = async (email, password) => {
    const op = start();
    try {
      const result = await authenticate(op, email, password);
      return owns(op) ? result : { success: false, error: 'Operación de autenticación cancelada.' };
    } catch {
      return { success: false, error: owns(op) ? 'Error de conexión con el servidor.' : 'Operación de autenticación cancelada.' };
    } finally { finish(op); }
  };

  const register: AuthContextType['register'] = async (name, email, password) => {
    const op = start();
    try {
      const { response, json } = await request(op, '/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      if (!owns(op)) return { success: false, error: 'Operación de autenticación cancelada.' };
      if (!response.ok || !json.success) {
        return { success: false, error: typeof json.message === 'string' ? json.message : 'No fue posible completar el registro.' };
      }
      // Same owner, separate bounded request; no nested login finalizer or revision handoff.
      const result = await authenticate(op, email, password);
      return owns(op) ? result : { success: false, error: 'Operación de autenticación cancelada.' };
    } catch {
      return { success: false, error: owns(op) ? 'Error de conexión con el servidor.' : 'Operación de autenticación cancelada.' };
    } finally { finish(op); }
  };

  function logout(): Promise<void> {
    if (pendingLogout) return pendingLogout.promise;
    cancel();
    if (!active) return Promise.reject(new Error('Logout cancelled'));
    logoutPhase = 'pending';
    options.update({ isLoading: false });
    let cancelLogout!: () => void;
    const promise = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!active || pendingLogout?.promise !== promise) return;
        pendingLogout = null;
        logoutPhase = 'complete';
        options.update({ token: null, user: null, isLoading: false });
        storage((value) => value.removeItem(TOKEN_KEY));
        resolve();
      }, LOGOUT_DELAY_MS);
      cancelLogout = () => {
        clearTimeout(timer);
        pendingLogout = null;
        logoutPhase = 'idle';
        reject(new Error('Logout cancelled'));
      };
    });
    pendingLogout = { promise, cancel: cancelLogout };
    return promise;
  }

  return {
    restore, login, register, logout,
    // Synchronous handoff state lets navigation and guards agree before React effects run.
    getLogoutPhase: () => logoutPhase,
    acknowledgeLogout: () => { if (logoutPhase === 'complete') logoutPhase = 'idle'; },
    dispose: () => { active = false; pendingLogout?.cancel(); logoutPhase = 'idle'; cancel(); },
  };
}
