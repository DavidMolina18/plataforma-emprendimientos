import type { AdminBusiness } from '../../types/business';

export const statusLabels = { PENDING: 'Pendientes', APPROVED: 'Aprobados', REJECTED: 'Rechazados' } as const;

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
