// The .ics feed of a Stufe (RFC 5545), hand-written: CRLF lines, text escaping, lines folded
// at 75 octets without splitting a UTF-8 character, times in UTC.
import { zurichToUtc } from './time.ts';

export interface IcsUebung {
  id: number;
  date: string;
  startTime: string;
  endTime: string;
  treffpunkt: string;
  schluss: string;
  thema: string;
  mitnehmen: string;
  beschreibung: string;
  status: 'published' | 'cancelled';
  cancelReason: string | null;
  sequence: number;
  updatedAt: Date;
}

export interface IcsCalendar {
  stufe: { slug: string; name: string; shortName: string };
  webOrigin: string;
  uebungen: IcsUebung[];
}

/** TEXT value escaping: backslash first, then ; , and newlines. */
export const escapeText = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n|\r/g, '\\n');

const encoder = new TextEncoder();

/** Folds a content line to at most 75 octets per line, never inside a UTF-8 character. */
export function fold(line: string): string {
  const out: string[] = [];
  let current = '';
  let octets = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    // Continuation lines start with a space, which counts towards their 75 octets.
    const limit = out.length === 0 ? 75 : 74;
    if (octets + size > limit) {
      out.push(current);
      current = '';
      octets = 0;
    }
    current += char;
    octets += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

/** 2027-01-09T13:00:00.000Z → 20270109T130000Z */
const utcStamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

export function renderCalendar({ stufe, webOrigin, uebungen }: IcsCalendar): string {
  const name = stufe.shortName || stufe.name;
  const page = `${webOrigin}/stufe/${stufe.slug}`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pfadi St. Justus Flums//Waegwiiser//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`Pfadi St. Justus – ${name}`)}`,
    `X-WR-CALDESC:${escapeText(`Übungen der ${stufe.name}: ${page}`)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];
  for (const u of uebungen) {
    const cancelled = u.status === 'cancelled';
    const title = `${name}: ${u.thema || 'Übung'}`;
    const details = [
      `Zeit: ${u.startTime}–${u.endTime} Uhr`,
      u.treffpunkt && `Treffpunkt: ${u.treffpunkt}`,
      u.schluss && `Schluss: ${u.schluss}`,
      u.mitnehmen && `Mitnehmen: ${u.mitnehmen}`,
      cancelled && `Fällt aus${u.cancelReason ? `: ${u.cancelReason}` : '.'}`,
    ].filter(Boolean);
    const description = [details.join('\n'), u.beschreibung, page].filter(Boolean).join('\n\n');
    const stamp = utcStamp(u.updatedAt);
    lines.push(
      'BEGIN:VEVENT',
      `UID:uebung-${u.id}@st-justus.ch`,
      // From updatedAt, so the body (and its ETag) only changes when an Übung does.
      `DTSTAMP:${stamp}`,
      `LAST-MODIFIED:${stamp}`,
      `SEQUENCE:${u.sequence}`,
      `DTSTART:${utcStamp(zurichToUtc(u.date, u.startTime))}`,
      `DTEND:${utcStamp(zurichToUtc(u.date, u.endTime))}`,
      `SUMMARY:${escapeText(cancelled ? `Abgesagt: ${title}` : title)}`,
      ...(u.treffpunkt ? [`LOCATION:${escapeText(u.treffpunkt)}`] : []),
      `DESCRIPTION:${escapeText(description)}`,
      `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
      `URL:${page}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
