import { useState } from 'react';

export interface OwnedSession<T> {
  businessId: string;
  token: string;
  scope: unknown;
  session: T;
}

/** Pure selection: constructing a controller must not start requests or subscriptions. */
export function selectOwnerSession<T>(
  previous: OwnedSession<T> | null, businessId: string, token: string,
  create: () => T, scope?: unknown,
): OwnedSession<T> {
  if (previous && previous.businessId === businessId && previous.token === token && previous.scope === scope) return previous;
  return { businessId, token, scope, session: create() };
}

/** Reset before committing new credentials, without putting credentials in React keys. */
export function useOwnerSession<T>(businessId: string, token: string, create: () => T, scope?: unknown): T {
  const [owner, setOwner] = useState(() => selectOwnerSession(null, businessId, token, create, scope));
  const current = selectOwnerSession(owner, businessId, token, create, scope);
  if (current !== owner) setOwner(current);
  return current.session;
}
