const withYear = new Intl.DateTimeFormat('de-CH', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const withoutYear = new Intl.DateTimeFormat('de-CH', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** '2027-01-09' → 'Samstag, 9. Januar' (with the year when it isn't this year). */
export function formatDate(date: string, today = new Date()): string {
  const d = new Date(`${date}T00:00:00Z`);
  return (d.getUTCFullYear() === today.getFullYear() ? withoutYear : withYear).format(d);
}
