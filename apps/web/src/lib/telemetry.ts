import { API_BASE } from './api';

export type TelemetryEvent = {
  businessId: string;
  eventType: 'profile_view' | 'qr_scan' | 'whatsapp_click' | 'directions_click';
  source: string;
  metadata?: Record<string, unknown>;
};
export type TelemetryTransport = {
  beacon?: (url: string, body: Blob) => boolean;
  fetch: typeof fetch;
};

/** Delivery is best effort: never delay or cancel the user's navigation. */
export function trackTelemetry(event: TelemetryEvent, transport?: TelemetryTransport): void {
  try {
    const body = JSON.stringify({ ...event, metadata: event.metadata ?? {} });
    const url = `${API_BASE}/telemetry`;
    let accepted = false;
    try {
      const beacon = transport ? transport.beacon
        : typeof navigator !== 'undefined' && navigator.sendBeacon
          ? navigator.sendBeacon.bind(navigator) : undefined;
      accepted = beacon?.(url, new Blob([body], { type: 'application/json' })) ?? false;
    } catch {
      // A refused/unavailable beacon can still use the fallback transport.
    }
    if (accepted) return;
    const send = transport?.fetch ?? fetch;
    void send(url, {
      method: 'POST', body, keepalive: true, credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => undefined);
  } catch {
    // Serialization, missing APIs and synchronous transport failures are isolated.
  }
}
