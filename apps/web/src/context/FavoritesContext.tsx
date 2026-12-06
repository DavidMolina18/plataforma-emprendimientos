'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE } from '../lib/api';
import { createFavoritesOperations, emptyFavorites, favoritesSessionKey, ownsFavoritesSession, visibleFavorites, type FavoritesState } from './favorites-operations';

export interface FavoritesValue extends FavoritesState {
  isFavorite(id: string): boolean;
  toggleFavorite(businessId: string): Promise<void>;
  retry(): Promise<void>;
  available: boolean;
}

export const FavoritesContext = createContext<FavoritesValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const current = useRef(auth);
  current.current = auth;
  const key = favoritesSessionKey(auth);
  const token = key ? auth.token! : '';
  const [published, setPublished] = useState(() => ({ key: '', state: emptyFavorites() }));
  const operations = useMemo(() => createFavoritesOperations({
    apiBase: API_BASE, token, isCurrent: () => ownsFavoritesSession(current.current, key),
    publish: (state) => setPublished({ key, state }),
    send: (...args) => fetch(...args),
  // Each controller captures its immutable identity but consults the live auth ref.
  }), [key, token]);
  // Mask old snapshots during render, before effect cleanup; never remount route/Navbar children.
  const state = visibleFavorites(key, published);
  useEffect(() => {
    void operations.start();
    return operations.dispose;
  }, [operations]);
  return <FavoritesContext.Provider value={{
    ...state, available: Boolean(token),
    isFavorite: (id) => state.favoriteIds.has(id),
    toggleFavorite: operations.toggle, retry: () => operations.load(),
  }}>
    {state.error && <div role="alert" className="fixed bottom-4 right-4 z-[70] max-w-sm rounded-xl border border-electricCyan/40 bg-carbon p-4 text-sm text-luminous shadow-xl">
      <p>{state.error}</p>
      <button type="button" disabled={state.loading} onClick={() => void operations.load()}
        className="mt-2 rounded px-2 py-1 text-electricCyan underline focus-visible:outline focus-visible:outline-electricCyan">
        {state.loading ? 'Consultando...' : 'Reintentar consulta'}
      </button>
    </div>}
    {children}
  </FavoritesContext.Provider>;
}

export function useFavorites() {
  const value = useContext(FavoritesContext);
  if (!value) throw new Error('useFavorites must be used inside FavoritesProvider');
  return value;
}
