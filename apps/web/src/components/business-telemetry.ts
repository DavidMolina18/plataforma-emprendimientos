import { fetchPeriodAnalytics, type AnalyticsDays, type BusinessTelemetry } from '../lib/business-telemetry';

export type PeriodState = { days: AnalyticsDays; loading: boolean; data: BusinessTelemetry | null; error: string | null };

/** One private business/token owner; replaced synchronously when ownership changes. */
export function createPeriodController(options: {
  businessId: string; token: string; allowed(): boolean;
  read?: typeof fetchPeriodAnalytics;
}) {
  let state: PeriodState = { days: 30, loading: true, data: null, error: null };
  const listeners = new Set<() => void>();
  let generation = 0;
  let active = false;
  let abort: AbortController | undefined;
  const publish = (value: PeriodState) => { state = value; listeners.forEach((listener) => listener()); };
  const invalidate = () => { generation++; abort?.abort(); };
  async function load(days: AnalyticsDays) {
    invalidate();
    const current = generation;
    if (!active || !options.allowed()) {
      publish({ days, loading: false, data: null, error: 'La sesión no está disponible para consultar métricas.' });
      return;
    }
    abort = new AbortController();
    publish({ days, loading: true, data: null, error: null });
    try {
      const data = await (options.read ?? fetchPeriodAnalytics)(options.businessId, days, options.token, abort.signal);
      if (active && current === generation) {
        publish(options.allowed() ? { days, loading: false, data, error: null }
          : { days, loading: false, data: null, error: 'La sesión cambió. Inicia sesión de nuevo.' });
      }
    } catch {
      if (active && current === generation) publish({
        days, loading: false, data: null, error: 'No fue posible cargar las métricas. Revisa tu sesión o intenta de nuevo.',
      });
    }
  }
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => state,
    start() { active = true; return load(state.days); },
    select: load,
    refresh() { return load(state.days); },
    dispose() { active = false; invalidate(); },
  };
}
