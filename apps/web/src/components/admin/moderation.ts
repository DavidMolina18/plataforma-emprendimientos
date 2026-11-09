import type { AdminBusiness, BusinessStatus, ModerationDecision } from '../../types/business';

export const statusLabels = { PENDING: 'Pendientes', APPROVED: 'Aprobados', REJECTED: 'Rechazados' } as const;

export function adminAccess(loading: boolean, authenticated: boolean, role: string | undefined, token: string | null): 'loading' | 'denied' | 'allowed' {
  if (loading) return 'loading';
  return authenticated && role === 'ADMIN' && token ? 'allowed' : 'denied';
}

export function dismissNoticeAfter(dismiss: () => void): () => void {
  const timer = setTimeout(dismiss, 5000);
  return () => clearTimeout(timer);
}

export function emptyStatusMessage(status: BusinessStatus): string {
  return status === 'PENDING' ? 'No hay emprendimientos pendientes por moderar' : `No hay emprendimientos en «${statusLabels[status]}».`;
}

export function displayDate(value: string | null): string {
  if (!value || Number.isNaN(new Date(value).getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(new Date(value));
}

export function displayModality(address: string | null | undefined): string {
  if (!address?.trim()) return 'Modalidad no especificada';
  return address.toLowerCase().includes('digital')
    ? 'Digital (según la dirección)'
    : 'Presencial (según la dirección)';
}

export function safeImageUrl(value: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** PATCH returns no joins: preserve the private projection already loaded. */
export function mergeModeratedBusiness(previous: AdminBusiness, update: Omit<AdminBusiness, 'owner'>): AdminBusiness {
  return { ...previous, ...update, owner: previous.owner, category: update.category ?? previous.category };
}

/** A request owns a revision; invalidation rejects late results even if abort is ignored. */
export class RequestRevision {
  private revision = 0;
  invalidate(): number { return ++this.revision; }
  isCurrent(revision: number): boolean { return revision === this.revision; }
}

type ModerationTransport = {
  list: (status: BusinessStatus, token: string, signal: AbortSignal) => Promise<AdminBusiness[]>;
  update: (id: string, decision: ModerationDecision, token: string, signal: AbortSignal) => Promise<Omit<AdminBusiness, 'owner'>>;
};

type ModerationSnapshot = {
  status: BusinessStatus;
  rows: AdminBusiness[] | null;
  pending: ReadonlySet<string>;
  error: string;
  mutationError: string;
  notice: string;
  loading: boolean;
};

/** One identity-keyed workspace owns this lifecycle, including its asynchronous work. */
export class ModerationSession {
  private snapshot: ModerationSnapshot = {
    status: 'PENDING', rows: null, pending: new Set(), error: '', mutationError: '', notice: '', loading: false,
  };
  // Keep original order, hiding only locked IDs. A failed decision needs no index reconstruction.
  private sourceRows: AdminBusiness[] | null = null;
  private locks = new Map<string, AbortController>();
  private read: AbortController | null = null;
  private revision = new RequestRevision();
  private active = false;
  private listeners = new Set<() => void>();

  constructor(private token: string, private transport: ModerationTransport) {}

  getSnapshot = (): ModerationSnapshot => this.snapshot;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private publish(patch: Partial<ModerationSnapshot> = {}) {
    this.snapshot = {
      ...this.snapshot, ...patch,
      rows: this.sourceRows?.filter((row) => !this.locks.has(row.id)) ?? null,
      pending: new Set(this.locks.keys()),
    };
    this.listeners.forEach((listener) => listener());
  }

  start() {
    this.active = true;
    void this.reload();
  }

  dispose() {
    this.active = false;
    this.revision.invalidate();
    this.read?.abort();
    this.locks.forEach((controller) => controller.abort());
    this.locks.clear();
    this.sourceRows = null;
    this.publish({ error: '', mutationError: '', notice: '', loading: false });
  }

  async reload() {
    if (!this.active || this.locks.size) return;
    this.read?.abort();
    const controller = new AbortController();
    this.read = controller;
    const ticket = this.revision.invalidate();
    this.publish({ error: '', loading: true });
    try {
      const rows = await this.transport.list(this.snapshot.status, this.token, controller.signal);
      if (!this.active || controller.signal.aborted || !this.revision.isCurrent(ticket)) return;
      this.sourceRows = rows;
      this.publish({ loading: false });
    } catch (failure: unknown) {
      if (this.active && !controller.signal.aborted && this.revision.isCurrent(ticket)) {
        this.publish({ error: failure instanceof Error ? failure.message : 'No fue posible cargar los emprendimientos.', loading: false });
      }
    }
  }

  selectStatus(status: BusinessStatus) {
    if (!this.active || status === this.snapshot.status) return;
    this.revision.invalidate();
    this.read?.abort();
    this.sourceRows = null;
    this.publish({ status, error: '', mutationError: '', loading: false });
    // Defer destination reads until every mutation settles; no partially stale list can win.
    void this.reload();
  }

  clearNotice() { if (this.active) this.publish({ notice: '' }); }

  async decide(business: AdminBusiness, decision: ModerationDecision): Promise<boolean> {
    if (!this.active || this.locks.has(business.id) || business.status === decision
      || !this.sourceRows?.some((row) => row.id === business.id && row.status === business.status)) return false;
    const controller = new AbortController();
    this.locks.set(business.id, controller);
    this.revision.invalidate();
    this.read?.abort();
    // Synchronous notification BEFORE invoking/awaiting PATCH is the optimistic boundary.
    this.publish({ mutationError: '', notice: '', loading: false });
    try {
      const update = await this.transport.update(business.id, decision, this.token, controller.signal);
      if (!this.active || controller.signal.aborted) return false;
      const merged = mergeModeratedBusiness(business, update);
      this.sourceRows = this.sourceRows?.flatMap((row) => row.id !== business.id ? [row]
        : merged.status === this.snapshot.status ? [merged] : []) ?? null;
      this.publish({ notice: `«${business.name}»: ${decision === 'APPROVED' ? 'aprobado' : 'rechazado'} correctamente.` });
      return true;
    } catch (failure: unknown) {
      if (this.active && !controller.signal.aborted) {
        this.publish({ mutationError: `«${business.name}»: ${failure instanceof Error ? failure.message : 'No fue posible guardar el cambio.'}` });
      }
      return false;
    } finally {
      if (this.locks.get(business.id) === controller) this.locks.delete(business.id);
      if (this.active && !controller.signal.aborted) {
        this.publish();
        // An unchanged tab rolls back in place, without a refresh overwriting failed rows.
        if (this.sourceRows === null && !this.locks.size) void this.reload();
      }
    }
  }
}
