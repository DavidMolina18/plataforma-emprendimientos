import { fetchMyBusiness, OwnerApiError, updateBusinessHours } from '../lib/api';
import { openingHoursSchema, weekDays, type OpeningHours, type HoursSlot, type WeekDay } from '../lib/business-hours';

const clone = (hours: OpeningHours): OpeningHours => hours === null ? null
  : Object.fromEntries(Object.entries(hours).map(([key, slots]) => [key, slots?.map((slot) => ({ ...slot }))]));

/** Blanks are editable, never fabricated persisted opening times. */
export function editHoursDay(hours: OpeningHours, day: WeekDay, slots: HoursSlot[]): OpeningHours {
  return { ...clone(hours), [day]: slots.map((slot) => ({ ...slot })) };
}
export function copyMonday(hours: OpeningHours): OpeningHours {
  const next = clone(hours) ?? {};
  for (const day of weekDays.slice(1, 5)) next[day] = (next.mon ?? []).map((slot) => ({ ...slot }));
  return next;
}
export interface HoursEditorState {
  loaded: OpeningHours;
  draft: OpeningHours;
  busy: boolean;
  needsRefresh: boolean;
  error: string | null;
  notice: string | null;
}
interface Dependencies {
  write(hours: OpeningHours, signal: AbortSignal): Promise<{ opening_hours: OpeningHours }>;
  read(signal: AbortSignal): Promise<OpeningHours>;
  confirmed(hours: OpeningHours): void;
}

/** Constructor is render-pure. Each credential/business identity owns one controller. */
export class HoursEditorController {
  private state: HoursEditorState;
  private listeners = new Set<() => void>();
  private active = false;
  private epoch = 0;
  private controller?: AbortController;
  constructor(initial: OpeningHours, private readonly api: Dependencies) {
    this.state = { loaded: clone(initial), draft: clone(initial), busy: false, needsRefresh: false, error: null, notice: null };
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(change: Partial<HoursEditorState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
  start() { this.active = true; this.epoch++; }
  dispose() {
    this.active = false;
    this.epoch++;
    if (this.state.busy) this.state = { ...this.state, busy: false, needsRefresh: true, notice: null };
    this.controller?.abort();
  }
  edit(hours: OpeningHours) {
    if (!this.active || this.state.busy || this.state.needsRefresh) return;
    this.update({ draft: clone(hours), error: null, notice: null });
  }
  reset() { this.edit(this.state.loaded); }
  async refresh() {
    if (!this.active || this.state.busy) return;
    const epoch = this.epoch;
    const controller = new AbortController();
    this.controller = controller;
    const current = () => this.active && epoch === this.epoch && !controller.signal.aborted;
    this.update({ busy: true, error: null, notice: null });
    try {
      const hours = openingHoursSchema.parse(await this.api.read(controller.signal));
      if (!current()) return;
      this.api.confirmed(hours);
      this.update({ loaded: clone(hours), draft: clone(hours), needsRefresh: false });
    } catch (error) {
      if (current()) this.update({ needsRefresh: true, error: error instanceof OwnerApiError ? error.message : 'No fue posible actualizar el horario. Reintenta la actualización.' });
    } finally {
      if (current()) this.update({ busy: false });
    }
  }
  async save() {
    if (!this.active || this.state.busy || this.state.needsRefresh) return false;
    const parsed = openingHoursSchema.safeParse(this.state.draft);
    if (!parsed.success) {
      this.update({ error: 'Completa las horas de apertura y cierre; deben ser distintas. Máximo dos franjas por día.', notice: null });
      return false;
    }
    const epoch = this.epoch;
    const controller = new AbortController();
    this.controller = controller;
    const current = () => this.active && epoch === this.epoch && !controller.signal.aborted;
    // The synchronous lock precedes the first await, including duplicate native clicks.
    this.update({ busy: true, error: null, notice: null });
    try {
      const response = await this.api.write(parsed.data, controller.signal);
      const hours = openingHoursSchema.parse(response.opening_hours);
      if (!current()) return false;
      this.api.confirmed(hours);
      this.update({ loaded: clone(hours), draft: clone(hours), notice: 'Horario guardado.' });
      try {
        const refreshed = openingHoursSchema.parse(await this.api.read(controller.signal));
        if (!current()) return false;
        this.api.confirmed(refreshed);
        this.update({ loaded: clone(refreshed), draft: clone(refreshed) });
      } catch {
        if (current()) this.update({ notice: 'Horario guardado; no se pudo actualizar. Actualiza antes de volver a guardar.', needsRefresh: true });
      }
      return current();
    } catch (error) {
      if (current()) {
        const definitive = error instanceof OwnerApiError && [400, 401, 403, 404, 409, 413, 422].includes(error.status);
        this.update({ needsRefresh: !definitive || (error instanceof OwnerApiError && [401, 403, 404, 409].includes(error.status)),
          error: definitive ? error.message : 'No se pudo confirmar el guardado. Actualiza el horario antes de reintentar.' });
      }
      return false;
    } finally {
      if (current()) this.update({ busy: false });
    }
  }
}

export function createHoursEditor(businessId: string, token: string, initial: OpeningHours, confirmed: Dependencies['confirmed']) {
  return new HoursEditorController(initial, {
    write: (hours, signal) => updateBusinessHours(businessId, hours, token, signal),
    read: async (signal) => {
      const business = await fetchMyBusiness(token, signal);
      if (business?.id !== businessId) throw new OwnerApiError(409, 'El emprendimiento activo cambió. Recarga el panel.');
      return business.opening_hours ?? null;
    },
    confirmed,
  });
}
