import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planSeries, SERIES_MAX, seriesProblem } from '../src/series.ts';
import { zurichToUtc } from '../src/time.ts';

test('a weekly series starts at the first matching weekday', () => {
  const { dates } = planSeries({
    weekday: 6, // Saturday
    interval: 1,
    from: '2027-01-05', // a Tuesday
    to: '2027-01-31',
    exceptions: [],
  });
  assert.deepEqual(dates, ['2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30']);
});

test('every two weeks', () => {
  const { dates } = planSeries({
    weekday: 3,
    interval: 2,
    from: '2027-01-06',
    to: '2027-02-28',
    exceptions: [],
  });
  assert.deepEqual(dates, ['2027-01-06', '2027-01-20', '2027-02-03', '2027-02-17']);
});

test('single dates, ranges (holidays) and existing Übungen are skipped', () => {
  const { dates, skipped } = planSeries({
    weekday: 6,
    interval: 1,
    from: '2027-02-01',
    to: '2027-03-31',
    exceptions: [{ from: '2027-02-13', to: '2027-02-27' }, { from: '2027-03-20' }],
    existing: ['2027-03-06'],
  });
  assert.deepEqual(dates, ['2027-02-06', '2027-03-13', '2027-03-27']);
  assert.deepEqual(skipped, [
    { date: '2027-02-13', reason: 'exception' },
    { date: '2027-02-20', reason: 'exception' },
    { date: '2027-02-27', reason: 'exception' },
    { date: '2027-03-06', reason: 'exists' },
    { date: '2027-03-20', reason: 'exception' },
  ]);
});

test('a series across both DST switches keeps 14:00 local time', () => {
  const { dates } = planSeries({
    weekday: 7,
    interval: 1,
    from: '2027-03-21',
    to: '2027-11-07',
    exceptions: [],
  });
  assert.ok(dates.includes('2027-03-28') && dates.includes('2027-10-31'));
  const utcHour = (date: string) => zurichToUtc(date, '14:00').getUTCHours();
  assert.equal(utcHour('2027-03-21'), 13, 'winter time');
  assert.equal(utcHour('2027-03-28'), 12, 'summer time from the switch day on');
  assert.equal(utcHour('2027-10-24'), 12, 'still summer time');
  assert.equal(utcHour('2027-10-31'), 13, 'winter time again');
  assert.ok(dates.every((d) => [12, 13].includes(utcHour(d))));
});

test('limits: maximum count, range length and order', () => {
  const plan = (from: string, to: string) => ({
    weekday: 1,
    interval: 1 as const,
    from,
    to,
    exceptions: [],
  });
  const long = planSeries(plan('2027-01-01', '2028-06-30'));
  assert.ok(long.dates.length > SERIES_MAX);
  assert.match(seriesProblem(plan('2027-01-01', '2028-06-30'), long.dates.length)!, /höchstens 60/);
  assert.match(seriesProblem(plan('2027-01-01', '2029-06-30'), 10)!, /731 Tage/);
  assert.match(seriesProblem(plan('2027-02-01', '2027-01-01'), 1)!, /vor dem Startdatum/);
  assert.equal(seriesProblem(plan('2027-01-01', '2027-06-30'), 26), null);
});
