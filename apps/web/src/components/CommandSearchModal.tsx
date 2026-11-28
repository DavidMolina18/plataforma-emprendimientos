'use client';

import React, { Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { Search, X, LoaderCircle, History, Tag, Store } from 'lucide-react';
import {
  businessSearchHref, categorySearchHref, clearRecent, createSpotlightSearch, emptySpotlight,
  readRecent, rememberSearch, validSearch, type SpotlightBusiness, type SpotlightState,
} from '../lib/spotlight-search';
import { containSearchFocus, isSearchShortcut, nextSearchIndex } from './command-search-dialog';

type SearchSession = ReturnType<typeof createSpotlightSearch>;
type Option = { label: string; group: string; href?: string; business?: SpotlightBusiness; recent?: string };
const storage = () => localStorage;
const modalityLabels = { PHYSICAL: 'Físico', HYBRID: 'Híbrido', ONLINE: 'En línea' };

function SearchRouteObserver({ close }: { close: () => void }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => { close(); }, [pathname, query, close]);
  return null;
}

/** Persistent public controller: independent of loading/auth menu animation lifetimes. */
export function CommandSearchModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mac, setMac] = useState(false);
  const openRef = useRef(false);
  const previousFocus = useRef<HTMLElement | null>(null);
  const session = useRef<SearchSession | null>(null);
  const close = useCallback(() => {
    session.current?.dispose();
    openRef.current = false;
    setOpen(false);
  }, []);
  const toggle = useCallback(() => {
    if (openRef.current) close();
    else {
      // React autoFocus runs before passive effects; capture the return target before mounting.
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      openRef.current = true;
      setOpen(true);
    }
  }, [close]);
  useEffect(() => {
    setMac(/Mac|iPhone|iPad|iPod/i.test(navigator.platform));
    const keydown = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event)) return;
      event.preventDefault();
      if (!event.repeat) toggle();
    };
    window.addEventListener('keydown', keydown);
    return () => { window.removeEventListener('keydown', keydown); session.current?.dispose(); };
  }, [toggle]);
  return <>
    <button type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open}
      aria-label="Buscar emprendimientos" aria-keyshortcuts="Control+k Meta+k"
      className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slateVeil bg-carbon px-2 py-2 text-xs text-mist hover:text-luminous focus-visible:outline focus-visible:outline-2 focus-visible:outline-electricCyan sm:px-3">
      <Search aria-hidden="true" className="h-4 w-4" />
      <span>Buscar...</span><kbd className="hidden rounded border border-slateVeil px-1 text-[10px] lg:inline">{mac ? '⌘K' : 'Ctrl K'}</kbd>
    </button>
    <Suspense fallback={null}><SearchRouteObserver close={close} /></Suspense>
    {open && createPortal(<SearchDialog close={close} session={session} previousFocus={previousFocus.current} navigate={(href) => {
      close(); router.push(href);
    }} />, document.body)}
  </>;
}

export function SearchDialog({ close, navigate, session, previousFocus = null }: {
  close: () => void; navigate: (href: string) => void;
  session: { current: SearchSession | null };
  previousFocus?: HTMLElement | null;
}) {
  const id = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SpotlightState>(emptySpotlight);
  const [recents, setRecents] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const current = createSpotlightSearch((next) => { setState(next); setActive(0); });
    session.current = current;
    setRecents(readRecent(storage));
    const release = containSearchFocus(dialog.current!, input.current!, close, document, previousFocus);
    return () => { current.dispose(); if (session.current === current) session.current = null; release(); };
  }, [close, session, previousFocus]);
  const options: Option[] = query.trim() ? [
    ...state.categories.map((category) => ({ label: category.name, group: 'Categorías', href: categorySearchHref(category.slug) })),
    ...state.businesses.map((business) => ({ label: business.name, group: 'Emprendimientos', href: businessSearchHref(business.slug), business })),
  ] : recents.map((recent) => ({ label: recent, group: 'Búsquedas recientes', recent }));
  const selected = active >= 0 && active < options.length ? active : -1;
  useEffect(() => {
    if (selected >= 0) document.getElementById(`${id}-option-${selected}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [selected, options.length, id]);
  const change = (value: string) => {
    // Update the request owner synchronously, not in a post-render debounce effect.
    session.current?.update(value);
    setQuery(value);
    setActive(0);
  };
  const remember = () => {
    if (validSearch(query)) setRecents((current) => rememberSearch(query, current, storage));
  };
  const select = (option: Option) => {
    if (option.recent) { change(option.recent); input.current?.focus(); return; }
    if (option.href) { remember(); navigate(option.href); }
  };
  return <motion.div className="fixed inset-0 z-50 bg-deepInk/80 backdrop-blur-md flex items-start justify-center overflow-y-auto px-3 py-[8vh] sm:px-6"
    initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : 0.15 }}
    onPointerDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <motion.div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} tabIndex={-1}
      initial={reduced ? false : { opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: reduced ? 0 : 0.18 }}
      className="max-w-2xl w-full bg-carbon border border-slateVeil rounded-2xl shadow-2xl overflow-hidden flex max-h-[84dvh] flex-col">
      <h2 id={`${id}-title`} className="sr-only">Búsqueda global</h2>
      <div className="flex items-center gap-3 border-b border-slateVeil p-4">
        <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-electricCyan" />
        <input ref={input} autoFocus role="combobox" aria-label="Buscar emprendimientos, productos, historias o barrios"
          aria-autocomplete="list" aria-expanded={true} aria-controls={`${id}-list`}
          aria-activedescendant={selected >= 0 ? `${id}-option-${selected}` : undefined}
          aria-describedby={`${id}-status`} autoComplete="off" spellCheck={false}
          value={query} maxLength={80} onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setActive(nextSearchIndex(selected, event.key === 'ArrowDown' ? 1 : -1, options.length));
            } else if (event.key === 'Enter' && !event.repeat) {
              event.preventDefault();
              if (selected >= 0) select(options[selected]!);
              else remember();
            }
          }}
          placeholder="Buscar emprendimientos, productos, historias o barrios..."
          className="min-w-0 flex-1 bg-transparent py-2 text-sm text-luminous placeholder:text-mist focus:outline-none sm:text-base" />
        <button type="button" onClick={close} aria-label="Cerrar búsqueda"
          className="rounded-lg p-2 text-mist hover:text-luminous focus-visible:outline focus-visible:outline-electricCyan">
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto p-2">
        <p id={`${id}-status`} role="status" aria-live="polite" className="flex items-center gap-2 px-3 py-3 text-sm text-mist">
          {state.loading && <LoaderCircle aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />}
          {state.loading ? 'Buscando...' : state.error ?? (
            !query.trim() ? 'Busca en todo el catálogo o repite una búsqueda reciente.' :
              !validSearch(query) ? 'Escribe al menos 2 caracteres.' :
                options.length ? `${options.length} resultados` : 'No se encontraron resultados.')}
        </p>
        {!query.trim() && recents.length > 0 && <button type="button"
          onClick={() => { clearRecent(storage); setRecents([]); setActive(0); input.current?.focus(); }}
          className="mx-3 mb-2 rounded text-xs text-electricCyan underline focus-visible:outline focus-visible:outline-electricCyan">
          Borrar búsquedas recientes
        </button>}
        <div id={`${id}-list`} role="listbox" aria-label="Resultados de búsqueda" aria-busy={state.loading}>
          {['Búsquedas recientes', 'Categorías', 'Emprendimientos'].map((group) => {
            const rows = options.map((option, index) => ({ option, index })).filter(({ option }) => option.group === group);
            if (!rows.length) return null;
            return <div role="group" aria-label={group} key={group}>
              <p aria-hidden="true" className="px-3 pb-2 pt-3 text-xs font-semibold uppercase tracking-wider text-mist">{group}</p>
              {rows.map(({ option, index }) => <div key={`${group}-${index}`} id={`${id}-option-${index}`}
                role="option" aria-selected={index === selected}
                onPointerMove={() => setActive(index)} onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(option)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 ${index === selected ? 'border-electricCyan/50 bg-electricCyan/10 text-electricCyan' : 'border-transparent text-luminous'}`}>
                {option.business ? <SearchLogo business={option.business} /> :
                  option.recent ? <History aria-hidden="true" className="h-5 w-5 shrink-0 text-mist" /> : <Tag aria-hidden="true" className="h-5 w-5 shrink-0 text-tealPulse" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{option.label}</p>
                  {option.business?.tagline && <p className="truncate text-xs text-mist">{option.business.tagline}</p>}
                  {option.business && <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-mist">
                    {option.business.category && <span>{option.business.category.name}</span>}
                    {option.business.modality && <span className="rounded bg-slateVeil px-1.5 py-0.5 text-tealPulse">{modalityLabels[option.business.modality]}</span>}
                  </div>}
                </div>
              </div>)}
            </div>;
          })}
        </div>
      </div>
      <p className="border-t border-slateVeil px-5 py-3 text-xs text-mist">↑ ↓ para elegir · Enter para abrir · Esc para cerrar</p>
    </motion.div>
  </motion.div>;
}

function SearchLogo({ business }: { business: SpotlightBusiness }) {
  return <span aria-hidden="true" className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slateVeil text-mist">
    <Store className="h-5 w-5" />
    {business.logo_image && <img key={business.logo_image} src={business.logo_image} alt="" referrerPolicy="no-referrer"
      onError={(event) => { event.currentTarget.hidden = true; }} className="absolute inset-0 h-full w-full object-cover" />}
  </span>;
}
