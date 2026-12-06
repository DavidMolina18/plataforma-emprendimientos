'use client';

import React from 'react';
import { Bookmark } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';

export function activateBookmark(event: { preventDefault(): void; stopPropagation(): void }, options: {
  blocked(): boolean; authenticated: boolean; login(): void; toggle(): Promise<void>;
}) {
  event.preventDefault();
  event.stopPropagation();
  if (options.blocked()) return;
  if (!options.authenticated) { options.login(); return; }
  void options.toggle();
}

export function BookmarkControl({ name, saved, pending, disabled, onClick }: {
  name: string; saved: boolean; pending: boolean; disabled: boolean;
  onClick: React.MouseEventHandler<HTMLButtonElement>;
}) {
  return <button type="button" aria-label={`${saved ? 'Quitar de guardados' : 'Guardar'}: ${name}`}
    title={saved ? 'Quitar de guardados' : 'Guardar'} aria-pressed={saved} aria-busy={pending}
    disabled={disabled || pending} onClick={onClick}
    className={`rounded-full border border-electricCyan/60 bg-carbon/95 p-2.5 text-electricCyan shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electricCyan disabled:opacity-60 ${saved ? 'ring-1 ring-electricCyan' : 'hover:bg-slateVeil'}`}>
    <Bookmark aria-hidden="true" className={`h-5 w-5 ${saved ? 'fill-current' : ''}`} />
  </button>;
}

export function BookmarkButton({ businessId, businessName }: { businessId: string; businessName: string }) {
  const favorites = useFavorites();
  const auth = useAuth();
  const router = useRouter();
  const pending = favorites.pendingIds.has(businessId);
  const blocked = () => auth.isLoading || auth.getLogoutPhase() !== 'idle'
    || pending || favorites.uncertainIds.has(businessId);
  return <BookmarkControl name={businessName} saved={favorites.isFavorite(businessId)}
    pending={pending} disabled={auth.isLoading || favorites.uncertainIds.has(businessId)}
    onClick={(event) => activateBookmark(event, {
      blocked, authenticated: auth.isAuthenticated,
      login: () => router.replace('/login'), toggle: () => favorites.toggleFavorite(businessId),
    })} />;
}
