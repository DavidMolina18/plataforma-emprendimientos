import type { AuthContextType } from '../types/auth';

export function isProtectedLogoutPath(path: string) {
  return ['/dashboard', '/admin', '/emprendimientos/nuevo'].some(
    (root) => path === root || path.startsWith(`${root}/`),
  );
}

export function shouldRedirectToLogin(
  isLoading: boolean, isAuthenticated: boolean,
  phase: ReturnType<AuthContextType['getLogoutPhase']>,
) {
  return !isLoading && !isAuthenticated && phase === 'idle';
}

export async function performLogout(options: Pick<AuthContextType, 'logout' | 'getLogoutPhase' | 'acknowledgeLogout'> & {
  lock: { current: boolean };
  isMounted: () => boolean;
  setPending: (pending: boolean) => void;
  getPath: () => string;
  replace: (path: string) => void;
}) {
  if (options.lock.current) return;
  options.lock.current = true;
  options.setPending(true);
  try {
    await options.logout();
    if (!options.isMounted() || options.getLogoutPhase() !== 'complete') return;
    if (isProtectedLogoutPath(options.getPath())) {
      // Keep the guard handoff until the new route commits, not just until replace returns.
      options.replace('/');
    } else {
      options.acknowledgeLogout();
    }
  } catch {
    // Superseded auth/disposal cancels logout; it must not trigger navigation.
  } finally {
    options.lock.current = false;
    if (options.isMounted()) options.setPending(false);
  }
}
