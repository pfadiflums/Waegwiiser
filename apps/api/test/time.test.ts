import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, isDate, isoWeekday, todayInZurich, zurichToUtc } from '../src/time.ts';

test('Zurich wall-clock time maps to UTC across both DST switches', () => {
  // Winter (CET, +1), summer (CEST, +2), and the days of both switches in 2027.
  assert.equal(zurichToUtc('2027-01-09', '14:00').toISOString(), '2027-01-09T13:00:00.000Z');
  assert.equal(zurichToUtc('2027-03-27', '14:00').toISOString(), '2027-03-27T13:00:00.000Z');
  assert.equal(zurichToUtc('2027-03-28', '14:00').toISOString(), '2027-03-28T12:00:00.000Z');
  assert.equal(zurichToUtc('2027-07-03', '09:30').toISOString(), '2027-07-03T07:30:00.000Z');
  assert.equal(zurichToUtc('2027-10-30', '14:00').toISOString(), '2027-10-30T12:00:00.000Z');
  assert.equal(zurichToUtc('2027-10-31', '14:00').toISOString(), '2027-10-31T13:00:00.000Z');
  // Right after the switches at night.
  assert.equal(zurichToUtc('2027-03-28', '03:00').toISOString(), '2027-03-28T01:00:00.000Z');
  assert.equal(zurichToUtc('2027-10-31', '04:00').toISOString(), '2027-10-31T03:00:00.000Z');
});

test("today is Zurich's date, not UTC's", () => {
  // 00:30 in Zurich on Sunday is still Saturday in UTC.
  assert.equal(todayInZurich(new Date('2027-01-09T23:30:00Z')), '2027-01-10');
  assert.equal(todayInZurich(new Date('2027-07-03T21:59:00Z')), '2027-07-03');
  assert.equal(todayInZurich(new Date('2027-07-03T22:00:00Z')), '2027-07-04');
});

test('date helpers', () => {
  assert.equal(addDays('2027-02-27', 2), '2027-03-01');
  assert.equal(addDays('2027-03-27', 1), '2027-03-28');
  assert.equal(isoWeekday('2027-01-09'), 6);
  assert.equal(isoWeekday('2027-01-10'), 7);
  assert.equal(isDate('2027-02-28'), true);
  assert.equal(isDate('2027-02-30'), false);
  assert.equal(isDate('2027-2-3'), false);
});
