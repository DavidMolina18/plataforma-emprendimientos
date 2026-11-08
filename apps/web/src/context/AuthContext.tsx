'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import type { AuthContextType, UserProfile } from '../types/auth';

const TOKEN_KEY = 'plataforma_token';
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Validate existing token and restore session on mount
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const storedToken = localStorage.getItem(TOKEN_KEY);
        if (!storedToken) {
          setIsLoading(false);
          return;
        }

        setToken(storedToken);

        const response = await fetch(`${API_BASE}/api/v1/auth/me`, {
          headers: {
            Authorization: `Bearer ${storedToken}`,
            Accept: 'application/json',
          },
        });

        if (response.ok) {
          const json = await response.json();
          if (json.data?.user) {
            setUser(json.data.user);
          } else {
            localStorage.removeItem(TOKEN_KEY);
            setToken(null);
          }
        } else {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
        }
      } catch (error) {
        console.error('Error during auth initialization:', error);
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
      try {
        setIsLoading(true);
        const response = await fetch(`${API_BASE}/api/v1/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ email, password }),
        });

        const json = await response.json();

        if (!response.ok || !json.success) {
          return {
            success: false,
            error: json.message || 'Correo electrónico o contraseña incorrectos.',
          };
        }

        const accessToken = json.data?.accessToken;
        const profile = json.data?.user;

        if (accessToken && profile) {
          localStorage.setItem(TOKEN_KEY, accessToken);
          setToken(accessToken);
          setUser(profile);
          return { success: true };
        }

        return { success: false, error: 'Respuesta inválida del servidor.' };
      } catch (error) {
        console.error('Error in login:', error);
        return { success: false, error: 'Error de conexión con el servidor.' };
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string
    ): Promise<{ success: boolean; error?: string }> => {
      try {
        setIsLoading(true);
        const response = await fetch(`${API_BASE}/api/v1/auth/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ name, email, password }),
        });

        const json = await response.json();

        if (!response.ok || !json.success) {
          return {
            success: false,
            error: json.message || 'No fue posible completar el registro.',
          };
        }

        // Automatically log in after registration
        return await login(email, password);
      } catch (error) {
        console.error('Error in register:', error);
        return { success: false, error: 'Error de conexión con el servidor.' };
      } finally {
        setIsLoading(false);
      }
    },
    [login]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value: AuthContextType = {
    user,
    token,
    isLoading,
    isAuthenticated: Boolean(user && token),
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

