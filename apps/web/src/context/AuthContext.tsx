'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AuthContextType, UserProfile } from '../types/auth';
import { API_BASE } from '../lib/api';
import { createAuthOperations } from './auth-operations';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const operationsRef = useRef<ReturnType<typeof createAuthOperations> | null>(null);
  if (!operationsRef.current) {
    operationsRef.current = createAuthOperations({
      apiBase: API_BASE,
      storage: () => localStorage,
      fetch: (...args) => fetch(...args),
      update: (update) => {
        if ('user' in update) setUser(update.user ?? null);
        if ('token' in update) setToken(update.token ?? null);
        if ('isLoading' in update) setIsLoading(update.isLoading ?? false);
      },
    });
  }
  const operations = operationsRef.current;

  useEffect(() => {
    void operations.restore();
    return operations.dispose;
  }, [operations]);

  const value: AuthContextType = {
    user, token, isLoading,
    isAuthenticated: Boolean(user && token),
    login: operations.login,
    register: operations.register,
    logout: operations.logout,
    getLogoutPhase: operations.getLogoutPhase,
    acknowledgeLogout: operations.acknowledgeLogout,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
