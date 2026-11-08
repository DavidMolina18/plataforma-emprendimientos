'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Menu,
  X,
  Sparkles,
  LayoutDashboard,
  LogOut,
  User,
  PlusCircle,
  Compass,
  Grid,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_LINKS = [
  { href: '/', label: 'Explorar', icon: Compass },
  { href: '/categorias', label: 'Categorías', icon: Grid },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, isAuthenticated, logout, isLoading } = useAuth();

  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside or Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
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

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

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
          <div className="flex items-center gap-8">
            <Link
              href="/"
              className="flex items-center gap-2.5 group outline-none focus-visible:ring-2 focus-visible:ring-electricCyan rounded-lg"
            >
              <div className="w-9 h-9 rounded-xl bg-carbon border border-slateVeil flex items-center justify-center text-tealPulse group-hover:border-electricCyan/60 transition-colors shadow-inner">
                <Sparkles className="w-4 h-4 text-tealPulse group-hover:rotate-12 transition-transform duration-300" />
              </div>
              <span className="font-extrabold text-lg sm:text-xl tracking-tight text-luminous">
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
                    className={`relative px-4 py-2 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-1 focus-visible:ring-electricCyan rounded-md ${
                      isActive ? 'text-luminous' : 'text-mist hover:text-luminous'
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

          {/* Right: Auth Action Buttons / Profile (Desktop) */}
          <div className="hidden md:flex items-center gap-3">
            {isLoading ? (
              <div className="h-9 w-28 rounded-lg bg-slateVeil/40 animate-pulse" />
            ) : isAuthenticated && user ? (
              /* Authenticated Profile Dropdown */
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setProfileDropdownOpen((prev) => !prev)}
                  className="flex items-center gap-2.5 p-1.5 pl-3 rounded-full bg-carbon/70 border border-slateVeil/80 hover:border-electricCyan/50 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
                  aria-expanded={profileDropdownOpen}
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
                  {profileDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.15, ease: 'easeOut' }}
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
                        <button
                          type="button"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            logout();
                          }}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Cerrar sesión</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              /* Unauthenticated State */
              <div className="flex items-center gap-3">
                <Link
                  href="/login"
                  className="border border-slateVeil text-luminous hover:bg-carbon rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
                >
                  Iniciar sesión
                </Link>
                <Link
                  href="/emprendimientos/nuevo"
                  className="bg-electricCyan text-deepInk font-bold rounded-lg px-4 py-2 text-sm transition-transform duration-200 hover:scale-105 active:scale-95 shadow-md shadow-electricCyan/20 outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
                >
                  + Registrar Negocio
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Hamburger Button */}
          <div className="flex items-center md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
              className="p-2 rounded-lg bg-carbon border border-slateVeil text-mist hover:text-luminous transition-colors outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Animated Dropdown Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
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
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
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
            <div className="pt-3 border-t border-slateVeil/50 space-y-2.5">
              {isAuthenticated && user ? (
                <div className="space-y-3">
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

                  <button
                    type="button"
                    onClick={logout}
                    className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-red-500/10 border border-red-500/20 text-sm font-medium text-red-400 hover:bg-red-500/20 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5 pt-1">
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
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

