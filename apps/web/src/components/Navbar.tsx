'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Menu,
  X,
  Sparkles,
  LayoutDashboard,
  User,
  PlusCircle,
  Compass,
  Grid,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthLoading } from './AuthLoading';
import { LogoutButton } from './LogoutButton';
import { performLogout } from './logout-navigation';
import { AuthControlsTransition } from './AuthControlsTransition';
import { CommandSearchModal } from './CommandSearchModal';

const NAV_LINKS = [
  { href: '/', label: 'Explorar', icon: Compass },
  { href: '/categorias', label: 'Categorías', icon: Grid },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const { user, isAuthenticated, logout, isLoading, getLogoutPhase, acknowledgeLogout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const logoutLock = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const handleLogout = () => performLogout({
    logout, getLogoutPhase, acknowledgeLogout, lock: logoutLock,
    isMounted: () => mounted.current,
    setPending: setIsLoggingOut,
    getPath: () => window.location.pathname,
    replace: (path) => router.replace(path),
  });

  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside or Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (logoutLock.current) return;
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (logoutLock.current) return;
      if (event.key === 'Escape') {
        setProfileDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Acknowledge the logout handoff only after navigation commits.
  useEffect(() => {
    if (logoutLock.current) return;
    setMobileMenuOpen(false);
    setProfileDropdownOpen(false);
    acknowledgeLogout();
  }, [pathname, acknowledgeLogout]);

  useEffect(() => {
    if (!isAuthenticated) setProfileDropdownOpen(false);
  }, [isAuthenticated]);

  const initials = user?.name
    ? user.name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()
    : 'U';

  return (
    <header className="sticky top-0 z-50 w-full bg-abyss/80 backdrop-blur-md border-b border-slateVeil/50 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          {/* Left: Branding */}
          <div className="flex items-center gap-3 lg:gap-8">
            <Link
              href="/"
              className="flex items-center gap-2.5 group outline-none focus-visible:ring-2 focus-visible:ring-electricCyan rounded-lg"
            >
              <div className="w-9 h-9 rounded-xl bg-carbon border border-slateVeil flex items-center justify-center text-tealPulse group-hover:border-electricCyan/60 transition-colors shadow-inner">
                <Sparkles className="w-4 h-4 text-tealPulse group-hover:rotate-12 transition-transform duration-300" />
              </div>
              <span className="max-[380px]:hidden md:max-lg:hidden font-extrabold text-lg sm:text-xl tracking-tight text-luminous">
                Plataforma<span className="text-tealPulse">.</span>
              </span>
            </Link>

            {/* Center: Desktop Navigation Links */}
            <nav
              aria-label="Navegación principal"
              className="hidden md:flex items-center gap-1"
              onMouseLeave={() => setHoveredPath(null)}
            >
              {NAV_LINKS.map((link) => {
                const isActive = pathname === link.href;
                const isHovered = hoveredPath === link.href;

                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onMouseEnter={() => setHoveredPath(link.href)}
                    className={`relative px-2 lg:px-4 py-2 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-1 focus-visible:ring-electricCyan rounded-md ${isActive ? 'text-luminous' : 'text-mist hover:text-luminous'
                      }`}
                  >
                    <span>{link.label}</span>

                    {/* Bottom indicator for active or hovered */}
                    {(isHovered || (isActive && hoveredPath === null)) && (
                      <motion.div
                        layoutId="navIndicator"
                        className="absolute bottom-0 inset-x-2 h-0.5 bg-electricCyan rounded-full"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <CommandSearchModal />

          {/* Right: Auth Action Buttons / Profile (Desktop) */}
          <div className="hidden md:flex h-12 w-[19rem] lg:w-[21rem] shrink-0 items-center justify-end">
            <AnimatePresence mode="wait" initial={false}>
              {isLoading ? (
                <motion.div key="auth-loading" className="w-full"><AuthLoading /></motion.div>
              ) : isAuthenticated && user ? (
                /* Authenticated Profile Dropdown */
                <AuthControlsTransition key="user-menu" className="min-w-0 max-w-full">
                  <div className="relative min-w-0 max-w-full" ref={dropdownRef}>
                    <button
                      type="button"
                      disabled={isLoggingOut}
                      onClick={() => setProfileDropdownOpen((prev) => !prev)}
                      className="flex max-w-full items-center gap-2.5 p-1.5 pl-3 rounded-full bg-carbon/70 border border-slateVeil/80 hover:border-electricCyan/50 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
                      aria-expanded={profileDropdownOpen || isLoggingOut}
                      aria-haspopup="true"
                    >
                      <span className="text-xs font-medium text-mist max-w-[120px] truncate">
                        {user.name}
                      </span>
                      <div className="w-8 h-8 rounded-full bg-slateVeil border border-slateVeil/80 flex items-center justify-center text-xs font-bold text-tealPulse">
                        {initials}
                      </div>
                    </button>

                    {/* Dropdown Menu */}
                    <AnimatePresence>
                      {(profileDropdownOpen || isLoggingOut) && (
                        <motion.div
                          initial={{ opacity: 0, y: reducedMotion ? 0 : 10, scale: reducedMotion ? 1 : 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: reducedMotion ? 0 : 10, scale: reducedMotion ? 1 : 0.95 }}
                          transition={{ duration: reducedMotion ? 0 : 0.15, ease: 'easeOut' }}
                          className="absolute right-0 mt-2 w-56 rounded-xl bg-carbon border border-slateVeil/80 shadow-2xl py-2 z-50 backdrop-blur-xl"
                        >
                          {/* User Info Header */}
                          <div className="px-4 py-2.5 border-b border-slateVeil/50">
                            <p className="text-sm font-semibold text-luminous truncate">{user.name}</p>
                            <p className="text-xs text-mist truncate">{user.email}</p>
                            {user.role === 'ADMIN' && (
                              <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded bg-electricCyan/15 text-electricCyan border border-electricCyan/30">
                                ADMINISTRADOR
                              </span>
                            )}
                          </div>

                          {/* Dropdown Links */}
                          <div className="py-1">
                            <Link
                              href="/dashboard"
                              onClick={() => setProfileDropdownOpen(false)}
                              className="flex items-center gap-2.5 px-4 py-2 text-sm text-mist hover:text-luminous hover:bg-slateVeil/40 transition-colors"
                            >
                              <LayoutDashboard className="w-4 h-4 text-tealPulse" />
                              <span>Panel de control</span>
                            </Link>
                            {user.role === 'ADMIN' && (
                              <Link
                                href="/admin"
                                onClick={() => setProfileDropdownOpen(false)}
                                className="flex items-center gap-2.5 px-4 py-2 text-sm text-mist hover:text-luminous hover:bg-slateVeil/40 transition-colors"
                              >
                                <LayoutDashboard className="w-4 h-4 text-tealPulse" />
                                <span>Administración</span>
                              </Link>
                            )}
                            <Link
                              href="/emprendimientos/nuevo"
                              onClick={() => setProfileDropdownOpen(false)}
                              className="flex items-center gap-2.5 px-4 py-2 text-sm text-mist hover:text-luminous hover:bg-slateVeil/40 transition-colors"
                            >
                              <PlusCircle className="w-4 h-4 text-electricCyan" />
                              <span>Nuevo emprendimiento</span>
                            </Link>
                          </div>

                          {/* Logout Action */}
                          <div className="pt-1 border-t border-slateVeil/50">
                            <LogoutButton pending={isLoggingOut} onClick={handleLogout} />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </AuthControlsTransition>
              ) : (
                /* Unauthenticated State */
                <AuthControlsTransition key="public-buttons" className="flex w-full items-center justify-end gap-2 whitespace-nowrap">
                  <Link
                    href="/login"
                    className="border border-slateVeil text-luminous hover:bg-carbon rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
                  >
                    Iniciar sesión
                  </Link>
                  <Link
                    href="/emprendimientos/nuevo"
                    className="bg-electricCyan text-deepInk font-bold rounded-lg px-3 py-2 text-sm transition-transform duration-200 hover:scale-105 active:scale-95 shadow-md shadow-electricCyan/20 outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
                  >
                    + Registrar Negocio
                  </Link>
                </AuthControlsTransition>
              )}
            </AnimatePresence>
          </div>

          {/* Mobile Hamburger Button */}
          <div className="flex items-center md:hidden">
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen || isLoggingOut ? 'Cerrar menú' : 'Abrir menú'}
              className="p-2 rounded-lg bg-carbon border border-slateVeil text-mist hover:text-luminous transition-colors outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
            >
              {mobileMenuOpen || isLoggingOut ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Animated Dropdown Menu */}
      <AnimatePresence>
        {(mobileMenuOpen || isLoggingOut) && (
          <motion.div
            initial={{ opacity: 0, y: reducedMotion ? 0 : -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : -20 }}
            transition={{ duration: reducedMotion ? 0 : 0.2, ease: 'easeOut' }}
            className="md:hidden border-b border-slateVeil/60 bg-abyss/95 backdrop-blur-xl px-4 pt-3 pb-6 space-y-4"
          >
            {/* Mobile Nav Links */}
            <nav className="flex flex-col space-y-1">
              {NAV_LINKS.map((link) => {
                const isActive = pathname === link.href;
                const Icon = link.icon;

                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${isActive
                        ? 'bg-slateVeil text-electricCyan font-semibold'
                        : 'text-mist hover:text-luminous hover:bg-carbon'
                      }`}
                  >
                    <Icon className="w-4 h-4 text-tealPulse" />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Mobile Auth Actions */}
            <div className="min-h-[11rem] pt-3 border-t border-slateVeil/50 space-y-2.5">
              <div className="min-h-[11rem]">
                <AnimatePresence mode="wait" initial={false}>
                  {isLoading ? (
                    <motion.div key="auth-loading"><AuthLoading mobile /></motion.div>
                  ) : isAuthenticated && user ? (
                    <AuthControlsTransition key="user-menu" className="space-y-3">
                      <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-carbon/50 border border-slateVeil/50">
                        <div className="w-9 h-9 rounded-full bg-slateVeil flex items-center justify-center text-xs font-bold text-tealPulse">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-luminous truncate">{user.name}</p>
                          <p className="text-xs text-mist truncate">{user.email}</p>
                        </div>
                      </div>

                      <Link
                        href="/dashboard"
                        className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-carbon border border-slateVeil text-sm font-medium text-luminous hover:bg-slateVeil/60 transition-colors"
                      >
                        <LayoutDashboard className="w-4 h-4 text-tealPulse" />
                        <span>Ir al panel de control</span>
                      </Link>

                      {user.role === 'ADMIN' && (
                        <Link
                          href="/admin"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-carbon border border-slateVeil text-sm font-medium text-luminous hover:bg-slateVeil/60 transition-colors"
                        >
                          <LayoutDashboard className="w-4 h-4 text-tealPulse" />
                          <span>Administración</span>
                        </Link>
                      )}

                      <LogoutButton mobile pending={isLoggingOut} onClick={handleLogout} />
                    </AuthControlsTransition>
                  ) : (
                    <AuthControlsTransition key="public-buttons" className="flex flex-col gap-2.5 pt-1">
                      <Link
                        href="/login"
                        className="w-full text-center py-2.5 px-4 rounded-lg border border-slateVeil text-sm font-medium text-luminous hover:bg-carbon transition-colors"
                      >
                        Iniciar sesión
                      </Link>
                      <Link
                        href="/emprendimientos/nuevo"
                        className="w-full text-center py-2.5 px-4 rounded-lg bg-electricCyan text-deepInk text-sm font-bold shadow-md shadow-electricCyan/20 active:scale-95 transition-transform"
                      >
                        + Registrar Negocio
                      </Link>
                    </AuthControlsTransition>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
