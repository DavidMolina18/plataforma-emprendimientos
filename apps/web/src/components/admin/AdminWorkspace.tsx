'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { fetchAdminBusinesses, updateBusinessStatus } from '../../lib/api';
import type { AdminBusiness, BusinessStatus, ModerationDecision } from '../../types/business';
import { adminButton, BusinessCard } from './BusinessCard';
import { ModerationDialog } from './ModerationDialog';
import { mergeModeratedBusiness, RequestRevision, statusLabels } from './moderation';
import { StatusTabs } from './StatusTabs';

export function AdminWorkspace({ token }: { token: string }) {
  const [status, setStatus] = useState<BusinessStatus>('PENDING');
  const [rows, setRows] = useState<AdminBusiness[] | null>(null);
  const [error, setError] = useState('');
  const [mutationError, setMutationError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [selection, setSelection] = useState<{ business: AdminBusiness; mode: 'details' | 'reject' } | null>(null);
  const locks = useRef(new Map<string, AbortController>());
  const read = useRef<AbortController | null>(null);
  const revision = useRef(new RequestRevision());
  const mounted = useRef(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    mounted.current = true;
    const activeLocks = locks.current;
    return () => {
      mounted.current = false;
      revision.current.invalidate();
      read.current?.abort();
      activeLocks.forEach((controller) => controller.abort());
      activeLocks.clear();
    };
  }, []);

  useEffect(() => {
    if (pending.size) return;
    const controller = new AbortController();
    read.current = controller;
    const ticket = revision.current.invalidate();
    setError('');
    fetchAdminBusinesses(status, token, controller.signal).then((data) => {
      if (!controller.signal.aborted && revision.current.isCurrent(ticket)) setRows(data);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted && revision.current.isCurrent(ticket)) {
        setError(failure instanceof Error ? failure.message : 'No fue posible cargar los emprendimientos.');
      }
    });
    return () => { controller.abort(); revision.current.invalidate(); };
  }, [status, token, refresh, pending.size]);

  function selectStatus(value: BusinessStatus) {
    if (value === status) return;
    revision.current.invalidate();
    read.current?.abort();
    setRows(null);
    setError('');
    setMutationError('');
    setSelection(null);
    setStatus(value);
  }

  async function decide(business: AdminBusiness, decision: ModerationDecision) {
    if (locks.current.has(business.id)) return;
    const controller = new AbortController();
    locks.current.set(business.id, controller);
    setPending(new Set(locks.current.keys()));
    revision.current.invalidate();
    read.current?.abort();
    setMutationError('');
    setNotice('');
    try {
      const update = await updateBusinessStatus(business.id, decision, token, controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      const merged = mergeModeratedBusiness(business, update);
      setRows((current) => current?.flatMap((row) => row.id === business.id ? (merged.status === row.status ? [merged] : []) : [row]) ?? null);
      setSelection((current) => current?.business.id === business.id ? { business: merged, mode: 'details' } : current);
      setNotice(`«${business.name}»: ${decision === 'APPROVED' ? 'aprobado' : 'rechazado'} correctamente.`);
    } catch (failure: unknown) {
      if (mounted.current && !controller.signal.aborted) setMutationError(failure instanceof Error ? failure.message : 'No fue posible guardar el cambio.');
    } finally {
      if (locks.current.get(business.id) === controller) locks.current.delete(business.id);
      if (mounted.current && !controller.signal.aborted) {
        setPending(new Set(locks.current.keys()));
        setRefresh((value) => value + 1);
      }
    }
  }

  function requestDecision(business: AdminBusiness, decision: ModerationDecision) {
    if (decision === 'REJECTED') setSelection({ business, mode: 'reject' });
    else void decide(business, decision);
  }

  return <main className="min-h-screen bg-canvas px-4 py-12 text-luminous sm:px-8">
    <div className="mx-auto max-w-6xl">
      <header className="mb-8"><p className="mb-2 text-sm font-semibold uppercase tracking-widest text-electricCyan">Administración</p><h1 className="text-3xl font-bold sm:text-4xl">Moderación de emprendimientos</h1><p className="mt-3 text-mist">Revisa cada historia y gestiona su publicación.</p></header>
      <StatusTabs status={status} onChange={selectStatus} />
      <p role="status" aria-live="polite" className="mb-4 min-h-6 text-electricCyan">{notice}</p>
      {mutationError && <p role="alert" className="mb-4 rounded-xl border border-red-400/50 bg-red-950/40 p-4">{mutationError} Puedes volver a intentar la acción.</p>}
      {error && <div role="alert" className="mb-6 rounded-xl border border-red-400/50 bg-red-950/40 p-4"><p>{error}</p><button className={`${adminButton} mt-3 bg-slateVeil`} disabled={pending.size > 0} onClick={() => setRefresh((value) => value + 1)}>Reintentar carga</button></div>}
      <section id="admin-businesses" role="tabpanel" aria-labelledby="admin-active-tab" aria-busy={rows === null && !error} tabIndex={0}>
        {rows === null && !error && <p role="status" className="rounded-2xl bg-carbon p-10 text-center text-mist">{pending.size ? 'Esperando a que finalice el cambio…' : 'Cargando emprendimientos…'}</p>}
        {rows?.length === 0 && <p className="rounded-2xl border border-white/10 bg-carbon p-10 text-center text-mist">No hay emprendimientos en «{statusLabels[status]}».</p>}
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {rows?.map((business) => <motion.div key={business.id} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.2 }}>
            <BusinessCard business={business} pending={pending.has(business.id)} onDetails={() => setSelection({ business, mode: 'details' })} onDecision={(decision) => requestDecision(business, decision)} />
          </motion.div>)}
        </div>
      </section>
      {selection && <ModerationDialog business={selection.business} mode={selection.mode} pending={pending.has(selection.business.id)} error={mutationError}
        onClose={() => setSelection(null)} onCancelReject={() => setSelection({ ...selection, mode: 'details' })}
        onDecision={(decision) => selection.mode === 'reject' ? void decide(selection.business, decision) : requestDecision(selection.business, decision)} />}
    </div>
  </main>;
}
