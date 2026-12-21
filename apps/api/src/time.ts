// Europe/Zurich wall-clock dates and times, without a date library. Dates are 'YYYY-MM-DD'
// strings; day arithmetic uses a Date at UTC midnight, so DST never shifts a date.
export const TIME_ZONE = 'Europe/Zurich';

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function zurichFields(instant: number) {
  const f = Object.fromEntries(parts.formatToParts(instant).map((p) => [p.type, p.value]));
  return { y: +f.year, m: +f.month, d: +f.day, h: +f.hour, min: +f.minute, s: +f.second };
}

/** Zurich's UTC offset in ms at an instant (+1 h in winter, +2 h in summer). */
function offsetAt(instant: number) {
  const z = zurichFields(instant);
  return Date.UTC(z.y, z.m - 1, z.d, z.h, z.min, z.s) - Math.floor(instant / 1000) * 1000;
}

/** The instant of a Zurich wall-clock date and time ('2027-03-28', '14:00'). */
export function zurichToUtc(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, min);
  // The offset depends on the instant we are looking for: guess, then correct once.
  let utc = wall - offsetAt(wall);
  const corrected = wall - offsetAt(utc);
  if (corrected !== utc) utc = corrected;
  return new Date(utc);
}

/** Today's date in Zurich, independent of the server's time zone. */
export function todayInZurich(now = new Date()): string {
  const z = zurichFields(now.getTime());
  return toDate(new Date(Date.UTC(z.y, z.m - 1, z.d)));
}

const toDate = (d: Date) => d.toISOString().slice(0, 10);
const fromDate = (date: string) => new Date(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  const d = fromDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return toDate(d);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export const isoWeekday = (date: string) => fromDate(date).getUTCDay() || 7;

export const daysBetween = (from: string, to: string) =>
  Math.round((fromDate(to).getTime() - fromDate(from).getTime()) / 86_400_000);

/** True for a real calendar date in YYYY-MM-DD form (rejects 2027-02-30). */
export function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toDate(fromDate(value)) === value;
}
