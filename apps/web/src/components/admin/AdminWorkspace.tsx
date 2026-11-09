'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion';
import { fetchAdminBusinesses, updateBusinessStatus } from '../../lib/api';
import type { AdminBusiness, BusinessStatus, ModerationDecision } from '../../types/business';
import { adminButton, BusinessCard } from './BusinessCard';
import { ModerationDialog } from './ModerationDialog';
import { dismissNoticeAfter, emptyStatusMessage, ModerationSession } from './moderation';
import { StatusTabs } from './StatusTabs';

export function AdminWorkspace({ token }: { token: string }) {
  const [session] = useState(() => new ModerationSession(token, { list: fetchAdminBusinesses, update: updateBusinessStatus }));
  const { status, rows, error, mutationError, notice, pending, loading } = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const [selection, setSelection] = useState<{ business: AdminBusiness; mode: 'details' | 'reject' } | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    session.start();
    return () => session.dispose();
  }, [session]);

  useEffect(() => {
    if (notice) return dismissNoticeAfter(() => session.clearNotice());
  }, [notice, session]);

  function selectStatus(value: BusinessStatus) {
    if (value === status) return;
    setSelection(null);
    session.selectStatus(value);
  }

  async function decide(business: AdminBusiness, decision: ModerationDecision) {
    const work = session.decide(business, decision);
    if (session.getSnapshot().pending.has(business.id)) setSelection(null);
    await work;
  }

  function requestDecision(business: AdminBusiness, decision: ModerationDecision) {
    if (decision === 'REJECTED') setSelection({ business, mode: 'reject' });
    else void decide(business, decision);
  }

  return <main className="min-h-screen bg-canvas px-4 py-12 text-luminous sm:px-8">
    <div className="mx-auto max-w-6xl">
      <header className="mb-8"><p className="mb-2 text-sm font-semibold uppercase tracking-widest text-electricCyan">Administración</p><h1 className="text-3xl font-bold sm:text-4xl">Moderación de emprendimientos</h1><p className="mt-3 text-mist">Revisa cada historia y gestiona su publicación.</p></header>
      <StatusTabs status={status} onChange={selectStatus} />
      <div role="status" aria-live="polite" aria-atomic="true" className="pointer-events-none fixed bottom-6 right-4 z-50 max-w-sm text-electricCyan sm:right-8">
        <AnimatePresence>{notice && <motion.p key={notice} initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : 8 }} transition={{ duration: reduced ? 0 : 0.2 }} className="rounded-2xl border border-electricCyan/40 bg-carbon p-4 shadow-2xl">{notice}</motion.p>}</AnimatePresence>
      </div>
      {mutationError && <p role="alert" className="mb-4 rounded-xl border border-red-400/50 bg-red-950/40 p-4">{mutationError} Puedes volver a intentar la acción.</p>}
      {error && <div role="alert" className="mb-6 rounded-xl border border-red-400/50 bg-red-950/40 p-4"><p>{error}</p><button className={`${adminButton} mt-3 bg-slateVeil`} disabled={pending.size > 0} onClick={() => void session.reload()}>Reintentar carga</button></div>}
      <section id="admin-businesses" role="tabpanel" aria-labelledby="admin-active-tab" aria-busy={loading || (rows === null && !error) || pending.size > 0} tabIndex={0}>
        {rows === null && !error && <p role="status" className="rounded-2xl bg-carbon p-10 text-center text-mist">{pending.size ? 'Esperando a que finalice el cambio…' : 'Cargando emprendimientos…'}</p>}
        {rows?.length === 0 && pending.size > 0 && <p role="status" className="rounded-2xl bg-carbon p-10 text-center text-mist">Guardando cambios…</p>}
        <AnimatePresence mode="wait">
          {rows?.length === 0 && !loading && !error && !pending.size && <motion.p key={status} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.2 }} className="rounded-2xl border border-slateVeil/40 bg-carbon p-10 text-center text-mist">{emptyStatusMessage(status)}</motion.p>}
        </AnimatePresence>
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {rows?.map((business) => <AnimatedBusinessRow key={`${status}:${business.id}`} business={business} pending={pending.has(business.id)} onDetails={() => setSelection({ business, mode: 'details' })} onDecision={(decision) => requestDecision(business, decision)} />)}
          </AnimatePresence>
        </div>
      </section>
      {selection && <ModerationDialog business={selection.business} mode={selection.mode} pending={pending.has(selection.business.id)} error={mutationError}
        onClose={() => setSelection(null)} onCancelReject={() => setSelection({ ...selection, mode: 'details' })}
        onDecision={(decision) => selection.mode === 'reject' ? void decide(selection.business, decision) : requestDecision(selection.business, decision)} />}
    </div>
  </main>;
}

function AnimatedBusinessRow(props: Parameters<typeof BusinessCard>[0]) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  return <motion.div inert={!present} aria-hidden={!present} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -12 }} transition={{ duration: reduced ? 0 : 0.2 }}>
    <BusinessCard {...props} pending={props.pending || !present} />
  </motion.div>;
}
