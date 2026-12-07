import { trackTelemetry, type TelemetryEvent } from '../lib/telemetry';

/** The ref belongs to one mounted visit, not a global cross-visitor cache. */
export function recordProfileVisit(
  guard: { current: string | null }, businessId: string, ref: string | null,
  send: (event: TelemetryEvent) => void = trackTelemetry,
): void {
  const qr = ref === 'qr';
  const signature = JSON.stringify([businessId, qr]);
  if (guard.current === signature) return;
  guard.current = signature;
  send({ businessId, eventType: qr ? 'qr_scan' : 'profile_view', source: qr ? 'qr' : 'web' });
}
