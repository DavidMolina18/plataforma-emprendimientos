import React from 'react';
import { LoaderCircle, LogOut } from 'lucide-react';

export function LogoutButton({ pending, mobile = false, onClick }: {
  pending: boolean;
  mobile?: boolean;
  onClick: () => void;
}) {
  const Icon = pending ? LoaderCircle : LogOut;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-busy={pending}
      className={`w-full flex items-center gap-2.5 text-sm transition-colors disabled:cursor-wait disabled:opacity-70 ${
        mobile ? 'justify-center py-2.5 px-4 rounded-lg border font-medium' : 'px-4 py-2'
      } ${pending
        ? 'text-electricCyan border-electricCyan/20 bg-electricCyan/10'
        : 'text-red-400 border-red-500/20 hover:text-red-300 hover:bg-red-500/10'
      }`}
    >
      <Icon aria-hidden="true" className={`w-4 h-4 shrink-0 ${pending ? 'motion-safe:animate-spin' : ''}`} />
      <span role={pending ? 'status' : undefined} aria-live="polite">
        {pending ? 'Cerrando sesión...' : 'Cerrar sesión'}
      </span>
    </button>
  );
}
