'use client';

import { motion, useReducedMotion } from 'framer-motion';
import React from 'react';
import type { BusinessStatus } from '../../types/business';
import { statusLabels } from './moderation';

export function StatusTabs({ status, onChange }: { status: BusinessStatus; onChange: (status: BusinessStatus) => void }) {
  const reduced = useReducedMotion();
  const statuses = Object.keys(statusLabels) as BusinessStatus[];
  return <div role="tablist" aria-label="Estado de los emprendimientos" className="mb-8 flex gap-1 rounded-2xl bg-carbon p-2">
    {statuses.map((value, index) => <button key={value} role="tab" id={value === status ? 'admin-active-tab' : `admin-tab-${value}`}
      aria-selected={status === value} aria-controls="admin-businesses" tabIndex={value === status ? 0 : -1}
      onClick={() => onChange(value)} onKeyDown={(event) => {
        const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (index + offset + 3) % 3;
        if (offset || event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          onChange(statuses[next]);
          (event.currentTarget.parentElement?.children[next] as HTMLButtonElement)?.focus();
        }
      }} className="relative flex-1 rounded-xl px-2 py-3 text-sm font-semibold text-luminous focus-visible:outline focus-visible:outline-2 focus-visible:outline-electricCyan sm:text-base">
      {value === status && <motion.div aria-hidden="true" layoutId="activeAdminTab" transition={{ duration: reduced ? 0 : 0.2 }} className="absolute inset-0 rounded-xl border border-electricCyan/50 bg-electricCyan/10" />}
      <span className="relative">{statusLabels[value]}</span>
    </button>)}
  </div>;
}
