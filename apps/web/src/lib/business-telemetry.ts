import { z } from 'zod';
import { API_BASE, OwnerApiError } from './api';

export type AnalyticsDays = 7 | 30 | 90;
const count = z.number().finite().int().nonnegative();
const daysSchema = z.union([z.literal(7), z.literal(30), z.literal(90)]);
const reportSchema = z.object({
  days: daysSchema,
  summary: z.object({
    totalViews: count, totalQrScans: count, totalWhatsappClicks: count, totalDirectionsClicks: count,
    conversionRate: z.number().finite().nonnegative(),
  }).refine((summary) => summary.totalQrScans <= summary.totalViews),
  series: z.array(z.object({
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    profile_views: count, qr_scans: count, whatsapp_clicks: count, directions_clicks: count,
  })),
});
export type BusinessTelemetry = z.infer<typeof reportSchema>;
export type TelemetryDay = BusinessTelemetry['series'][number];

export async function fetchPeriodAnalytics(
  businessId: string, days: AnalyticsDays, token: string, signal?: AbortSignal, send: typeof fetch = fetch,
): Promise<BusinessTelemetry> {
  if (!token) throw new OwnerApiError(401, 'La sesión no está disponible. Inicia sesión de nuevo.');
  const response = await send(`${API_BASE}/businesses/${encodeURIComponent(businessId)}/analytics?days=${days}`, {
    signal, cache: 'no-store', credentials: 'omit',
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new OwnerApiError(response.status, response.status === 401 || response.status === 403
    ? 'No tienes acceso a estas métricas. Revisa tu sesión.' : 'No fue posible cargar las métricas. Intenta de nuevo.');
  const parsed = z.object({ success: z.literal(true), data: reportSchema }).safeParse(
    await response.json().catch(() => null),
  );
  if (!parsed.success || parsed.data.data.days !== days) {
    throw new OwnerApiError(502, 'El servidor devolvió métricas no válidas. Intenta de nuevo.');
  }
  return parsed.data.data;
}
