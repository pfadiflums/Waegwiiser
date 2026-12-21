import assert from 'node:assert/strict';
import { test } from 'node:test';
import ICAL from 'ical.js';
import { addDays, todayInZurich } from '../src/time.ts';
import { ADMIN, setupWithUsers, WOELFE } from './helpers.ts';

type Ctx = ReturnType<typeof setupWithUsers>;
type Uebung = { id: number; status: string; sequence: number; [key: string]: unknown };

const day = (offset: number) => addDays(todayInZurich(), offset);
const post = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) });

async function create(ctx: Ctx, fields: Record<string, unknown> = {}) {
  const res = await ctx.as(
    WOELFE,
    '/api/admin/stufen/woelfe/uebungen',
    post({ date: day(7), startTime: '14:00', endTime: '17:00', ...fields }),
  );
  assert.equal(res.status, 201, await res.clone().text());
  return (await res.json()) as Uebung;
}
const publish = (ctx: Ctx, ids: number[]) =>
  ctx.as(WOELFE, '/api/admin/uebungen/publish', post({ ids }));
const cancel = (ctx: Ctx, id: number, reason?: string) =>
  ctx.as(WOELFE, `/api/admin/uebungen/${id}/cancel`, post(reason ? { reason } : {}));
const patch = (ctx: Ctx, id: number, body: unknown) =>
  ctx.as(WOELFE, `/api/admin/uebungen/${id}`, { method: 'PATCH', body: JSON.stringify(body) });

async function feed(ctx: Ctx) {
  const res = await ctx.request('/api/stufen/woelfe/kalender.ics');
  assert.equal(res.status, 200);
  const text = await res.text();
  const events = new ICAL.Component(ICAL.parse(text))
    .getAllSubcomponents('vevent')
    .map((v) => new ICAL.Event(v));
  return { res, text, events };
}

test('the public list shows upcoming published and cancelled Übungen, never drafts', async () => {
  const ctx = setupWithUsers();
  const draft = await create(ctx, { thema: 'Entwurf' });
  const later = await create(ctx, { date: day(14), thema: 'Später' });
  const soon = await create(ctx, {
    date: day(0),
    startTime: '09:00',
    endTime: '11:00',
    thema: 'Heute',
  });
  const off = await create(ctx, { date: day(3), thema: 'Abgesagt' });
  const past = await create(ctx, { date: day(-1), thema: 'Gestern' });
  await publish(ctx, [later.id, soon.id, off.id, past.id]);
  await cancel(ctx, off.id, 'Zu viel Schnee');

  const res = await ctx.request('/api/stufen/woelfe/uebungen');
  assert.equal(res.status, 200);
  const list = (await res.json()) as Record<string, unknown>[];
  assert.deepEqual(
    list.map((u) => [u.thema, u.cancelled, u.cancelReason]),
    [
      ['Heute', false, null],
      ['Abgesagt', true, 'Zu viel Schnee'],
      ['Später', false, null],
    ],
  );
  assert.ok(!JSON.stringify(list).includes(String(draft.thema)));
  for (const key of ['id', 'status', 'sequence', 'updatedBy', 'updatedAt', 'stufeId']) {
    assert.ok(!(key in list[0]), `no ${key}`);
  }
  const limited = (await (await ctx.request('/api/stufen/woelfe/uebungen?limit=1')).json()) as [];
  assert.equal(limited.length, 1);
  assert.equal((await ctx.request('/api/stufen/woelfe/uebungen?limit=0')).status, 400);
  assert.equal((await ctx.request('/api/stufen/nope/uebungen')).status, 404);
});

test('PATCH changes only the fields sent; SEQUENCE grows once published', async () => {
  const ctx = setupWithUsers();
  const u = await create(ctx, { treffpunkt: 'Pfadihaus', mitnehmen: 'Znüni' });
  const draftEdit = (await (await patch(ctx, u.id, { thema: 'Wald' })).json()) as Uebung;
  assert.equal(draftEdit.sequence, 0, 'drafts were never in a calendar');
  assert.equal(draftEdit.treffpunkt, 'Pfadihaus');
  assert.equal(draftEdit.mitnehmen, 'Znüni');

  await publish(ctx, [u.id]);
  const seq = async () =>
    (await feed(ctx)).events.find((e) => e.uid === `uebung-${u.id}@st-justus.ch`)!.sequence;
  assert.equal(await seq(), 0);
  await patch(ctx, u.id, { startTime: '13:30' });
  assert.equal(await seq(), 1);
  await cancel(ctx, u.id, 'Regen');
  assert.equal(await seq(), 2);
  await ctx.as(WOELFE, `/api/admin/uebungen/${u.id}/uncancel`, { method: 'POST' });
  assert.equal(await seq(), 3);
  await patch(ctx, u.id, { beschreibung: 'Neu' });
  assert.equal(await seq(), 4);

  const now = (await (await ctx.as(WOELFE, `/api/admin/uebungen/${u.id}`)).json()) as Uebung;
  assert.equal(now.thema, 'Wald');
  assert.equal(now.startTime, '13:30');
  assert.equal(now.cancelReason, null);
  assert.equal((await patch(ctx, u.id, { endTime: '13:00' })).status, 400, 'end before start');
  assert.equal((await patch(ctx, u.id, { status: 'draft' })).status, 400, 'status is not editable');
  assert.equal((await patch(ctx, u.id, { date: '2027-02-30' })).status, 400);
  assert.equal((await patch(ctx, u.id, { thema: 'x'.repeat(81) })).status, 400);
});

test('status rules: delete only drafts, cancel only published, publish all or nothing', async () => {
  const ctx = setupWithUsers();
  const a = await create(ctx);
  const b = await create(ctx);
  await publish(ctx, [a.id]);
  assert.equal(
    (await ctx.as(WOELFE, `/api/admin/uebungen/${a.id}`, { method: 'DELETE' })).status,
    409,
  );
  assert.equal((await cancel(ctx, b.id)).status, 409, 'drafts are deleted, not cancelled');
  assert.equal((await publish(ctx, [a.id, b.id])).status, 409);
  const still = (await (await ctx.as(WOELFE, `/api/admin/uebungen/${b.id}`)).json()) as Uebung;
  assert.equal(still.status, 'draft', 'nothing changed');
  assert.equal((await cancel(ctx, a.id)).status, 200);
  assert.equal((await cancel(ctx, a.id)).status, 409, 'already cancelled');
  assert.equal((await publish(ctx, [999])).status, 404);
  assert.equal(
    (await ctx.as(WOELFE, `/api/admin/uebungen/${b.id}`, { method: 'DELETE' })).status,
    204,
  );
});

test('editors cannot publish Übungen of another Stufe', async () => {
  const ctx = setupWithUsers();
  const res = await ctx.as(
    ADMIN,
    '/api/admin/stufen/biber/uebungen',
    post({ date: day(7), startTime: '14:00', endTime: '16:00' }),
  );
  const biber = (await res.json()) as Uebung;
  const own = await create(ctx);
  assert.equal((await publish(ctx, [own.id, biber.id])).status, 403);
  const still = (await (await ctx.as(ADMIN, `/api/admin/uebungen/${own.id}`)).json()) as Uebung;
  assert.equal(still.status, 'draft');
});

test('admin list filters: upcoming, past, drafts', async () => {
  const ctx = setupWithUsers();
  const up = await create(ctx, { date: day(2) });
  const old = await create(ctx, { date: day(-2) });
  const draft = await create(ctx, { date: day(5) });
  await publish(ctx, [up.id, old.id]);
  const ids = async (filter: string) =>
    (
      (await (
        await ctx.as(WOELFE, `/api/admin/stufen/woelfe/uebungen?filter=${filter}`)
      ).json()) as Uebung[]
    ).map((u) => u.id);
  assert.deepEqual(await ids('upcoming'), [up.id]);
  assert.deepEqual(await ids('past'), [old.id]);
  assert.deepEqual(await ids('drafts'), [draft.id]);
});

test('a series: preview, then drafts without the removed and existing dates', async () => {
  const ctx = setupWithUsers();
  await create(ctx, { date: '2030-01-19' });
  const series = {
    weekday: 6,
    interval: 1,
    from: '2030-01-01',
    to: '2030-02-28',
    startTime: '14:00',
    endTime: '17:00',
    treffpunkt: 'Pfadihaus',
    exceptions: [{ from: '2030-02-09', to: '2030-02-23' }, { from: '2030-01-12' }],
  };
  const preview = await ctx.as(
    WOELFE,
    '/api/admin/stufen/woelfe/uebungen/series/preview',
    post(series),
  );
  assert.equal(preview.status, 200);
  const plan = (await preview.json()) as {
    dates: string[];
    skipped: { date: string; reason: string }[];
  };
  assert.deepEqual(plan.dates, ['2030-01-05', '2030-01-26', '2030-02-02']);
  assert.deepEqual(
    plan.skipped.map((s) => `${s.date} ${s.reason}`),
    [
      '2030-01-12 exception',
      '2030-01-19 exists',
      '2030-02-09 exception',
      '2030-02-16 exception',
      '2030-02-23 exception',
    ],
  );
  const drafts = await ctx.as(WOELFE, '/api/admin/stufen/woelfe/uebungen?filter=drafts');
  assert.equal(((await drafts.json()) as []).length, 1, 'the preview saves nothing');

  const created = await ctx.as(
    WOELFE,
    '/api/admin/stufen/woelfe/uebungen/series',
    post({ ...series, skip: ['2030-01-26'] }),
  );
  assert.equal(created.status, 201);
  const rows = (await created.json()) as Uebung[];
  assert.deepEqual(
    rows.map((r) => [r.date, r.status, r.treffpunkt, r.startTime]),
    [
      ['2030-01-05', 'draft', 'Pfadihaus', '14:00'],
      ['2030-02-02', 'draft', 'Pfadihaus', '14:00'],
    ],
  );
});

test('series limits', async () => {
  const ctx = setupWithUsers();
  const base = { weekday: 1, interval: 1, startTime: '18:00', endTime: '20:00' };
  const tooMany = await ctx.as(
    WOELFE,
    '/api/admin/stufen/woelfe/uebungen/series/preview',
    post({ ...base, from: '2030-01-01', to: '2031-06-30' }),
  );
  assert.equal(tooMany.status, 422);
  assert.match(((await tooMany.json()) as { error: { message: string } }).error.message, /60/);
  const backwards = await ctx.as(
    WOELFE,
    '/api/admin/stufen/woelfe/uebungen/series',
    post({ ...base, from: '2030-02-01', to: '2030-01-01' }),
  );
  assert.equal(backwards.status, 422);
  const badInterval = await ctx.as(
    WOELFE,
    '/api/admin/stufen/woelfe/uebungen/series/preview',
    post({ ...base, interval: 3, from: '2030-01-01', to: '2030-02-01' }),
  );
  assert.equal(badInterval.status, 400);
});

test('the feed: headers, ETag, drafts never, cancelled marked, 60 days back, stable UID', async () => {
  const ctx = setupWithUsers();
  const draft = await create(ctx, { thema: 'Geheimer Entwurf' });
  const live = await create(ctx, { thema: 'Postenlauf', date: day(10) });
  const off = await create(ctx, { date: day(3) });
  const recent = await create(ctx, { date: day(-59) });
  const old = await create(ctx, { date: day(-61) });
  await publish(ctx, [live.id, off.id, recent.id, old.id]);
  await cancel(ctx, off.id, 'Lager');

  const { res, text, events } = await feed(ctx);
  assert.equal(res.headers.get('content-type'), 'text/calendar; charset=utf-8');
  assert.equal(res.headers.get('cache-control'), 'public, max-age=900');
  const etag = res.headers.get('etag')!;
  assert.match(etag, /^".+"$/);
  assert.ok(!text.includes('Geheimer Entwurf'));
  assert.deepEqual(
    events.map((e) => e.uid).sort(),
    [live.id, off.id, recent.id].map((id) => `uebung-${id}@st-justus.ch`).sort(),
  );
  assert.ok(!events.some((e) => e.uid === `uebung-${draft.id}@st-justus.ch`));
  assert.ok(!events.some((e) => e.uid === `uebung-${old.id}@st-justus.ch`), 'older than 60 days');
  const cancelled = events.find((e) => e.uid === `uebung-${off.id}@st-justus.ch`)!;
  assert.equal(cancelled.component.getFirstPropertyValue('status'), 'CANCELLED');
  assert.equal(cancelled.summary, 'Abgesagt: Wölfe: Übung');
  assert.equal(
    events.find((e) => e.uid === `uebung-${live.id}@st-justus.ch`)!.summary,
    'Wölfe: Postenlauf',
  );

  const again = await ctx.request('/api/stufen/woelfe/kalender.ics', {
    headers: { 'if-none-match': etag },
  });
  assert.equal(again.status, 304);
  await patch(ctx, live.id, { thema: 'Postenlauf im Wald' });
  const changed = await feed(ctx);
  assert.notEqual(changed.res.headers.get('etag'), etag);
  assert.ok(
    changed.events.some((e) => e.uid === `uebung-${live.id}@st-justus.ch`),
    'same UID after an edit',
  );
  assert.equal((await ctx.request('/api/stufen/nope/kalender.ics')).status, 404);
});
