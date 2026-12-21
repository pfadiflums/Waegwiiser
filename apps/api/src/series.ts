// "Create series": which dates a weekly or fortnightly series covers. Pure, so it is easy to
// test; the route adds the dates that already have an Übung.
import { addDays, daysBetween, isoWeekday } from './time.ts';

export const SERIES_MAX = 60;
/** Only bounds the loop; the count limit is what normally applies. */
export const SERIES_MAX_DAYS = 731;

export interface SeriesPlan {
  weekday: number; // ISO, 1 = Monday
  interval: 1 | 2; // weeks
  from: string;
  to: string;
  /** Inclusive ranges; a single date has no `to`. */
  exceptions: { from: string; to?: string }[];
  /** Dates the Stufe already has an Übung on. */
  existing?: Iterable<string>;
}

export type Skipped = { date: string; reason: 'exception' | 'exists' };

export function planSeries(plan: SeriesPlan) {
  const existing = new Set(plan.existing ?? []);
  const inException = (date: string) =>
    plan.exceptions.some((e) => date >= e.from && date <= (e.to ?? e.from));
  const dates: string[] = [];
  const skipped: Skipped[] = [];
  let date = addDays(plan.from, (plan.weekday - isoWeekday(plan.from) + 7) % 7);
  for (; date <= plan.to; date = addDays(date, 7 * plan.interval)) {
    if (inException(date)) skipped.push({ date, reason: 'exception' });
    else if (existing.has(date)) skipped.push({ date, reason: 'exists' });
    else dates.push(date);
  }
  return { dates, skipped };
}

/** German message for an impossible series, or null. */
export function seriesProblem(plan: SeriesPlan, count: number): string | null {
  if (plan.to < plan.from) return 'Das Enddatum liegt vor dem Startdatum.';
  if (daysBetween(plan.from, plan.to) > SERIES_MAX_DAYS) {
    return `Eine Serie darf höchstens ${SERIES_MAX_DAYS} Tage umfassen.`;
  }
  if (count > SERIES_MAX) return `Eine Serie darf höchstens ${SERIES_MAX} Übungen haben.`;
  if (count === 0) return 'In diesem Zeitraum gibt es keine Daten für die Serie.';
  return null;
}
