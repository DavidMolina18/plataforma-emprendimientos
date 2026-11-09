'use client';

import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { AdminWorkspace } from '../../components/admin/AdminWorkspace';
import { adminAccess } from '../../components/admin/moderation';

export default function AdminPage() {
  const { user, token, isLoading, isAuthenticated } = useAuth();
  const access = adminAccess(isLoading, isAuthenticated, user?.role, token);
  if (access === 'loading') return <main className="min-h-screen bg-canvas p-12 text-luminous"><p role="status">Verificando sesión…</p></main>;
  if (access === 'denied' || !user || !token) return <main className="min-h-screen bg-canvas p-12 text-luminous"><h1 className="text-2xl font-bold">Acceso restringido</h1><p className="mt-4 text-mist">Esta sección está disponible únicamente para administradores.</p><Link href="/" className="mt-4 inline-block text-electricCyan underline">Volver al inicio</Link></main>;
  // Identity changes unmount all private state and abort the previous session's requests.
  return <AdminWorkspace key={`${user.id}:${token}`} token={token} />;
}
