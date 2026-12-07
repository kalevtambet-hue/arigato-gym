import { periodStart, type VolumePeriod } from './strengthStats';

const monthNames = [
  'Jaanuar', 'Veebruar', 'Märts', 'Aprill', 'Mai', 'Juuni',
  'Juuli', 'August', 'September', 'Oktoober', 'November', 'Detsember',
];

/** ISO 8601 week number (weeks start on Monday, week 1 contains 4 January). */
export function isoWeekNumber(date: Date) {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  return Math.ceil(((day.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function shortDate(date: Date) {
  return `${date.getDate()}.${date.getMonth() + 1}`;
}

/** Heading of a history period, e.g. "Nädal 49 · 30.11–6.12.2026" or "Detsember 2026". */
export function historyPeriodLabel(start: Date, period: VolumePeriod) {
  if (period === 'month') return `${monthNames[start.getMonth()]} ${start.getFullYear()}`;
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return `Nädal ${isoWeekNumber(start)} · ${shortDate(start)}–${shortDate(end)}.${end.getFullYear()}`;
}

export type HistoryPeriodGroup<T> = {
  /** Local start date of the period, YYYY-MM-DD. */
  key: string;
  start: Date;
  label: string;
  items: T[];
};

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Groups items into local weeks (Monday–Sunday) or calendar months. Only
 * periods that contain items are returned, newest first; items keep their
 * input order inside a group.
 */
export function groupByPeriod<T>(
  items: readonly T[],
  period: VolumePeriod,
  getPerformedAt: (item: T) => string,
): HistoryPeriodGroup<T>[] {
  const groups = new Map<string, HistoryPeriodGroup<T>>();
  for (const item of items) {
    const start = periodStart(new Date(getPerformedAt(item)), period);
    const key = dateKey(start);
    const group = groups.get(key) ?? { key, start, label: historyPeriodLabel(start, period), items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => right.key.localeCompare(left.key));
}
