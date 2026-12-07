import { z } from 'zod';

export const activeDropSchema = z.object({
  id: z.string(), title: z.string(), description: z.string().nullish(),
  expires_at: z.string(),
});
export const dropMetadataShape = {
  has_active_drop: z.boolean().nullish().catch(null),
  active_drop: activeDropSchema.nullish().catch(null),
  active_drop_title: z.string().nullish().catch(null),
  active_drop_expires_at: z.string().nullish().catch(null),
};
const metadataSchema = z.object(dropMetadataShape);
export function normalizeDropMetadata(input: unknown): DropMetadata {
  return metadataSchema.parse(input);
}
export interface DropMetadata {
  has_active_drop?: boolean | null;
  active_drop?: z.infer<typeof activeDropSchema> | null;
  active_drop_title?: string | null;
  active_drop_expires_at?: string | null;
}
export type ActiveDrop = z.infer<typeof activeDropSchema>;
const timestampSchema = z.string().datetime({ offset: true });

/** Offset-bearing timestamps only; local/ambiguous legacy dates are inactive. */
export function dropExpiry(value: unknown): number | null {
  if (!timestampSchema.safeParse(value).success || typeof value !== 'string') return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function activeDrop(row: DropMetadata, now: number | null): ActiveDrop | null {
  if (now === null || row.has_active_drop === false) return null;
  const parsed = metadataSchema.parse(row);
  const drop = parsed.active_drop ?? (parsed.active_drop_title && parsed.active_drop_expires_at
    ? { id: '', title: parsed.active_drop_title, expires_at: parsed.active_drop_expires_at } : null);
  const expiry = dropExpiry(drop?.expires_at);
  return drop?.title.trim() && expiry !== null && expiry > now ? drop : null;
}

export function remainingDropTime(expiresAt: string, now: number): string {
  const minutes = Math.max(1, Math.ceil(((dropExpiry(expiresAt) ?? now) - now) / 60000));
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function dropRows<T extends DropMetadata>(rows: T[], only: boolean, now: number | null): T[] {
  return only ? rows.filter((row) => activeDrop(row, now) !== null) : rows;
}

/** One cancellable timer, exact expiry wakeups and restoration after background throttling. */
export function watchDropClock(
  rows: DropMetadata[], publish: (now: number) => void,
  host: Pick<Window, 'setTimeout' | 'clearTimeout' | 'addEventListener' | 'removeEventListener'>,
  visibility: Pick<Document, 'addEventListener' | 'removeEventListener'>,
  now = Date.now,
) {
  let timer: number | undefined;
  let disposed = false;
  const tick = () => {
    if (disposed) return;
    if (timer !== undefined) host.clearTimeout(timer);
    const current = now();
    publish(current);
    const future = rows.map((row) => dropExpiry(row.active_drop?.expires_at ?? row.active_drop_expires_at))
      .filter((value): value is number => value !== null && value > current);
    timer = host.setTimeout(tick, Math.min(60000 - (current % 60000), ...future.map((value) => value - current)));
  };
  host.addEventListener('focus', tick);
  host.addEventListener('pageshow', tick);
  visibility.addEventListener('visibilitychange', tick);
  tick();
  return () => {
    disposed = true;
    if (timer !== undefined) host.clearTimeout(timer);
    host.removeEventListener('focus', tick);
    host.removeEventListener('pageshow', tick);
    visibility.removeEventListener('visibilitychange', tick);
  };
}
