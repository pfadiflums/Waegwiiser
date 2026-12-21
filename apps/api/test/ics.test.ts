import assert from 'node:assert/strict';
import { test } from 'node:test';
import ICAL from 'ical.js';
import { escapeText, fold, renderCalendar, type IcsUebung } from '../src/ics.ts';

const base: IcsUebung = {
  id: 7,
  date: '2027-03-28',
  startTime: '14:00',
  endTime: '17:00',
  treffpunkt: 'Pfadihaus, Flums',
  schluss: '',
  thema: '',
  mitnehmen: '',
  beschreibung: '',
  status: 'published',
  cancelReason: null,
  sequence: 0,
  updatedAt: new Date('2027-01-02T10:11:12.345Z'),
};
const stufe = { slug: 'woelfe', name: 'Wolfsstufe', shortName: 'Wölfe' };
const render = (uebungen: IcsUebung[]) =>
  renderCalendar({ stufe, webOrigin: 'https://st-justus.ch', uebungen });

test('escaping of backslash, semicolon, comma and newlines', () => {
  assert.equal(escapeText('a\\b;c,d\ne\r\nf'), 'a\\\\b\\;c\\,d\\ne\\nf');
});

test('folding at 75 octets never splits a UTF-8 character', () => {
  const line = `DESCRIPTION:${'Grüezi Wölfe, Über Äste und Öl! '.repeat(8)}`;
  const folded = fold(line);
  const parts = folded.split('\r\n');
  assert.ok(parts.length > 3);
  for (const [i, part] of parts.entries()) {
    assert.ok(Buffer.byteLength(part) <= 75, `line ${i} has ${Buffer.byteLength(part)} octets`);
    if (i > 0) assert.ok(part.startsWith(' '));
    assert.ok(!part.includes('\uFFFD'));
  }
  assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(''), line, 'unfolds losslessly');
  assert.equal(fold('SHORT:x'), 'SHORT:x');
});

test('the feed parses, uses CRLF and UTC times, and round-trips the text', () => {
  const text = render([
    {
      ...base,
      thema: 'Postenlauf; mit Seil, Karte & Kompass',
      schluss: 'Bahnhof Flums',
      mitnehmen: 'Znüni, Regenjacke\nTaschenlampe',
      beschreibung: 'Wir üben Kartenlesen. Backslash: \\ – Ende.',
    },
  ]);
  assert.ok(text.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(text), 'every line ends with CRLF');
  for (const line of text.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);

  const calendar = new ICAL.Component(ICAL.parse(text));
  assert.equal(calendar.getFirstPropertyValue('x-wr-calname'), 'Pfadi St. Justus – Wölfe');
  assert.equal(calendar.getFirstPropertyValue('refresh-interval')?.toString(), 'PT1H');
  assert.equal(calendar.getFirstPropertyValue('x-published-ttl'), 'PT1H');
  const event = new ICAL.Event(calendar.getFirstSubcomponent('vevent')!);
  assert.equal(event.uid, 'uebung-7@st-justus.ch');
  assert.equal(event.summary, 'Wölfe: Postenlauf; mit Seil, Karte & Kompass');
  assert.equal(event.location, 'Pfadihaus, Flums');
  // 28 March 2027 is the switch to summer time: 14:00 in Zurich is 12:00 UTC.
  assert.equal(event.startDate.toJSDate().toISOString(), '2027-03-28T12:00:00.000Z');
  assert.equal(event.endDate.toJSDate().toISOString(), '2027-03-28T15:00:00.000Z');
  assert.ok(event.startDate.zone === ICAL.Timezone.utcTimezone);
  assert.equal(event.sequence, 0);
  const description = event.description;
  assert.match(description, /Zeit: 14:00–17:00 Uhr/);
  assert.match(description, /Schluss: Bahnhof Flums/);
  assert.match(description, /Mitnehmen: Znüni, Regenjacke\nTaschenlampe/);
  assert.match(description, /Backslash: \\ – Ende\./);
  assert.match(description, /https:\/\/st-justus\.ch\/stufe\/woelfe$/);
  assert.equal(event.component.getFirstPropertyValue('status'), 'CONFIRMED');
  assert.equal(
    event.component.getFirstPropertyValue('dtstamp')?.toString(),
    '2027-01-02T10:11:12Z',
  );
});

test('cancelled Übungen are marked as cancelled with the reason', () => {
  const text = render([{ ...base, status: 'cancelled', cancelReason: 'Schnee', sequence: 2 }]);
  const event = new ICAL.Event(
    new ICAL.Component(ICAL.parse(text)).getFirstSubcomponent('vevent')!,
  );
  assert.equal(event.component.getFirstPropertyValue('status'), 'CANCELLED');
  assert.equal(event.summary, 'Abgesagt: Wölfe: Übung');
  assert.equal(event.sequence, 2);
  assert.match(event.description, /Fällt aus: Schnee/);
});
