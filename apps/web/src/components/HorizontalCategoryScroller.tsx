'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { bindCategoryScroller, centerCategory, scrollCategoryPage } from './horizontal-category-scroller';

interface Props {
  children: ReactNode;
  activeId: string | null;
  activeRef: RefObject<HTMLButtonElement | null>;
  contentKey: string;
}

export function HorizontalCategoryScroller({ children, activeId, activeRef, contentKey }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ canLeft: false, canRight: false });
  const reduced = Boolean(useReducedMotion());
  useEffect(() => {
    if (!host.current || !content.current) return;
    const session = bindCategoryScroller(host.current, content.current, setEdges);
    return () => session.dispose();
  }, [contentKey]);
  useEffect(() => {
    centerCategory(activeRef.current, reduced);
  }, [activeId, activeRef, contentKey, reduced]);

  return (
    <div className="relative min-w-0 w-full px-9">
      <div ref={host} className="overflow-x-auto no-scrollbar" style={{ scrollbarWidth: 'none' }}>
        <div ref={content} className="flex w-max min-w-full items-center gap-2 sm:gap-3 pb-3 pt-1">
          {children}
        </div>
      </div>
      {([-1, 1] as const).map((direction) => {
        if (!(direction === -1 ? edges.canLeft : edges.canRight)) return null;
        const Icon = direction === -1 ? ChevronLeft : ChevronRight;
        return (
          <div key={direction} className={`pointer-events-none absolute inset-y-0 flex w-16 items-center pb-2 from-[#05070d] via-[#05070d]/90 to-transparent ${direction === -1 ? 'left-0 justify-start bg-gradient-to-r' : 'right-0 justify-end bg-gradient-to-l'}`}>
            <button type="button" aria-label={direction === -1 ? 'Categorías anteriores' : 'Categorías siguientes'}
              onClick={() => { if (host.current) scrollCategoryPage(host.current, direction, reduced); }}
              className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-slateVeil bg-[#05070d] text-mist hover:text-electricCyan focus-visible:outline focus-visible:outline-electricCyan">
              <Icon aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
