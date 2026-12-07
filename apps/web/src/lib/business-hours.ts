import { z } from 'zod';

export const weekDays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WeekDay = typeof weekDays[number];
const dayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const time = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);
const slot = z.object({ open: time, close: time })
  .refine((value) => value.open !== value.close, { path: ['close'], message: 'Las horas deben ser distintas.' });
const day = z.array(slot).max(2).optional();
export const openingHoursSchema = z.object({
  mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day,
}).nullable();
export type OpeningHours = z.infer<typeof openingHoursSchema>;
export type HoursSlot = z.infer<typeof slot>;
export interface HoursMetadata { opening_hours?: OpeningHours; is_open_now?: boolean | null }
export const hoursMetadataShape = {
  opening_hours: openingHoursSchema.optional().catch(null),
  is_open_now: z.boolean().nullable().optional().catch(null),
};

const bogota = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Bogota', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
export function formatHoursTime(value: string): string {
  const hour = Number(value.slice(0, 2));
  return `${hour % 12 || 12}:${value.slice(3)} ${hour < 12 ? 'a. m.' : 'p. m.'}`;
}
const formatMinute = (value: number) => {
  const normalized = ((value % 1440) + 1440) % 1440;
  return formatHoursTime(`${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`);
};
export interface WeeklyHours {
  day: WeekDay;
  label: string;
  text: string;
  isToday: boolean;
}
export interface BusinessHoursEvaluation {
  hasSchedule: boolean;
  isOpen: boolean;
  badgeText: string;
  weekly: WeeklyHours[];
}

/** Weekly wall-clock intervals, not host-zone dates or a fixed UTC offset. */
export function evaluateBusinessHours(openingHours: unknown, now = new Date()): BusinessHoursEvaluation {
  const parsed = openingHoursSchema.safeParse(openingHours);
  const hours = parsed.success ? parsed.data : null;
  const hasSchedule = hours !== null && weekDays.some((key) => hours[key] !== undefined);
  const validNow = Number.isFinite(now.getTime());
  const parts = validNow ? bogota.formatToParts(now) : [];
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  const today = weekdays.indexOf(part('weekday') ?? '');
  const current = today * 1440 + Number(part('hour')) * 60 + Number(part('minute'));
  const weekly = weekDays.map((key, index) => ({
    day: key, label: dayNames[index], isToday: index === today,
    text: !hasSchedule ? 'Horario no disponible' : hours?.[key]?.length
      ? hours[key]!.map((entry) => `${formatHoursTime(entry.open)} – ${formatHoursTime(entry.close)}${entry.close < entry.open ? ' (+1 día)' : ''}`).join(' / ')
      : 'Cerrado',
  }));
  const result = { hasSchedule, isOpen: false, badgeText: 'Horario no disponible', weekly };
  if (!hasSchedule || !validNow) return result;

  // Adjacent weeks make Sunday carry, next-week opening and cyclic merges explicit.
  const intervals: { start: number; end: number }[] = [];
  for (let week = -1; week <= 2; week++) {
    weekDays.forEach((key, index) => hours?.[key]?.forEach((entry) => {
      const start = minutes(entry.open);
      const end = minutes(entry.close);
      intervals.push({ start: week * 10080 + index * 1440 + start,
        end: week * 10080 + index * 1440 + end + (end < start ? 1440 : 0) });
    }));
  }
  intervals.sort((a, b) => a.start - b.start);
  const merged: typeof intervals = [];
  for (const interval of intervals) {
    const previous = merged[merged.length - 1];
    if (previous && interval.start <= previous.end) previous.end = Math.max(previous.end, interval.end);
    else merged.push({ ...interval });
  }
  const qualifier = (target: number) => {
    const offset = Math.floor(target / 1440) - today;
    return offset === 0 ? 'hoy' : offset === 1 ? 'mañana' : `el ${dayNames[((Math.floor(target / 1440) % 7) + 7) % 7].toLowerCase()}`;
  };
  const active = merged.find((entry) => entry.start <= current && current < entry.end);
  if (active) {
    return { ...result, isOpen: true, badgeText: active.end - active.start >= 10080
      ? 'Abierto ahora'
      : `Abierto · Cierra ${qualifier(active.end)} a las ${formatMinute(active.end)}` };
  }
  const next = merged.find((entry) => entry.start > current);
  return { ...result, badgeText: next
    ? `Cerrado · Abre ${qualifier(next.start)} a las ${formatMinute(next.start)}`
    : 'Cerrado' };
}

export function openBusinesses<T extends HoursMetadata>(rows: T[], only: boolean, now: number | null): T[] {
  return only ? rows.filter((row) => now !== null && evaluateBusinessHours(row.opening_hours, new Date(now)).isOpen) : rows;
}
