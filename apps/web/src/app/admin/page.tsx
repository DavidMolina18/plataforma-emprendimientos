'use client';

import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { AdminWorkspace } from '../../components/admin/AdminWorkspace';

export default function AdminPage() {
  const { user, token, isLoading, isAuthenticated } = useAuth();
  if (isLoading) return <main className="min-h-screen bg-canvas p-12 text-luminous"><p role="status">Verificando sesión…</p></main>;
  if (!isAuthenticated || !user || !token) return <main className="min-h-screen bg-canvas p-12 text-luminous"><h1 className="text-2xl font-bold">Inicia sesión para continuar</h1><Link href="/login" className="mt-4 inline-block text-electricCyan underline">Iniciar sesión</Link></main>;
  if (user.role !== 'ADMIN') return <main className="min-h-screen bg-canvas p-12 text-luminous"><h1 className="text-2xl font-bold">Acceso restringido</h1><p className="mt-4 text-mist">Esta sección está disponible únicamente para administradores.</p><Link href="/" className="mt-4 inline-block text-electricCyan underline">Volver al inicio</Link></main>;
  // Identity changes unmount all private state and abort the previous session's requests.
  return <AdminWorkspace key={`${user.id}:${token}`} token={token} />;
}
