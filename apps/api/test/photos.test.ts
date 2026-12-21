import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { ADMIN, setupWithUsers, WOELFE } from './helpers.ts';

type Ctx = ReturnType<typeof setupWithUsers>;

/** A JPEG that carries GPS coordinates, a camera serial and XMP: everything must go. */
async function jpegWithGps() {
  const image = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: '#b78e60' },
  })
    .jpeg()
    .withExif({
      IFD0: { Copyright: 'SECRET-OWNER', Make: 'Phone' },
      IFD2: { BodySerialNumber: 'SECRET-SERIAL' },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '47/1 5/1 30/1',
        GPSLongitudeRef: 'E',
        GPSLongitude: '9/1 20/1 15/1',
      },
    })
    .withXmp(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="47,5.5N"/></rdf:RDF></x:xmpmeta>',
    )
    .toBuffer();
  const meta = await sharp(image).metadata();
  // The fixture really has GPS data: the GPS IFD pointer tag 0x8825 is in the EXIF block.
  assert.ok(meta.exif, 'fixture has EXIF');
  assert.ok(
    meta.exif.includes(Buffer.from([0x88, 0x25])) || meta.exif.includes(Buffer.from([0x25, 0x88])),
    'fixture has a GPS IFD',
  );
  assert.ok(meta.xmp, 'fixture has XMP');
  return image;
}

async function leiter(ctx: Ctx) {
  const res = await ctx.as(ADMIN, '/api/admin/stufen/woelfe/leiter', {
    method: 'POST',
    body: JSON.stringify({ pfadiname: 'Akela' }),
  });
  return ((await res.json()) as { id: number }).id;
}

const upload = (ctx: Ctx, id: number, data: Uint8Array, name = 'foto.jpg', type = 'image/jpeg') => {
  const form = new FormData();
  form.append('file', new File([data], name, { type }));
  return ctx.as(WOELFE, `/api/admin/leiter/${id}/photo`, { method: 'PUT', body: form });
};

const files = (ctx: Ctx) => {
  const dir = join(ctx.config.uploadsDir, 'leiter');
  return existsSync(dir) ? readdirSync(dir).sort() : [];
};

test('a photo becomes two square WebPs without any metadata', async () => {
  const ctx = setupWithUsers();
  const id = await leiter(ctx);
  const res = await upload(ctx, id, await jpegWithGps());
  assert.equal(res.status, 200, await res.clone().text());
  const body = (await res.json()) as { photo: { src: string; srcset: string } };
  assert.match(body.photo.src, /^http:\/\/localhost:3000\/files\/leiter\/[0-9a-f-]{36}-640\.webp$/);
  assert.match(body.photo.srcset, /-320\.webp 320w, .*-640\.webp 640w$/);

  const written = files(ctx);
  assert.equal(written.length, 2);
  for (const name of written) {
    const data = readFileSync(join(ctx.config.uploadsDir, 'leiter', name));
    const meta = await sharp(data).metadata();
    const size = name.endsWith('-320.webp') ? 320 : 640;
    assert.equal(meta.format, 'webp');
    assert.equal(meta.width, size);
    assert.equal(meta.height, size);
    assert.equal(meta.exif, undefined, 'no EXIF (and so no GPS)');
    assert.equal(meta.xmp, undefined, 'no XMP');
    assert.equal(meta.iptc, undefined, 'no IPTC');
    assert.equal(meta.icc, undefined, 'no ICC profile');
    const raw = data.toString('latin1');
    assert.doesNotMatch(raw, /SECRET|GPS|Phone|xmpmeta/);
  }

  // Served from /files with immutable caching.
  const served = await ctx.request(new URL(body.photo.src).pathname);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/webp');
  assert.equal(served.headers.get('cache-control'), 'public, max-age=31536000, immutable');
});

test('replacing or deleting a photo removes the old files', async () => {
  const ctx = setupWithUsers();
  const id = await leiter(ctx);
  await upload(ctx, id, await jpegWithGps());
  const first = files(ctx);
  const png = await sharp({ create: { width: 300, height: 300, channels: 4, background: '#fff' } })
    .png()
    .toBuffer();
  assert.equal((await upload(ctx, id, png, 'bild.png', 'image/png')).status, 200);
  const second = files(ctx);
  assert.equal(second.length, 2);
  assert.ok(
    first.every((f) => !second.includes(f)),
    'old files are gone',
  );

  const removed = await ctx.as(WOELFE, `/api/admin/leiter/${id}/photo`, { method: 'DELETE' });
  assert.equal(((await removed.json()) as { photo: unknown }).photo, null);
  assert.deepEqual(files(ctx), []);

  await upload(ctx, id, png, 'bild.png', 'image/png');
  await ctx.as(WOELFE, `/api/admin/leiter/${id}`, { method: 'DELETE' });
  assert.deepEqual(files(ctx), [], 'deleting the entry deletes its photo');
});

test('non-images, HEIC and files over 5 MB are rejected', async () => {
  const ctx = setupWithUsers();
  const id = await leiter(ctx);
  const text = await upload(ctx, id, new TextEncoder().encode('not a photo'), 'foto.jpg');
  assert.equal(text.status, 415);
  assert.match(((await text.json()) as { error: { message: string } }).error.message, /JPEG/);

  // AVIF stands in for HEIC: same HEIF container, which is refused with the HEIC message.
  const avif = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#000' } })
    .avif()
    .toBuffer();
  const heif = await upload(ctx, id, avif, 'IMG_0001.HEIC', 'image/heic');
  assert.equal(heif.status, 415);
  assert.match(((await heif.json()) as { error: { message: string } }).error.message, /HEIC/);

  const big = new Uint8Array(5 * 1024 * 1024 + 1);
  const tooBig = await upload(ctx, id, big);
  assert.equal(tooBig.status, 413);
  assert.deepEqual(files(ctx), []);
});

test('/files serves only photo file names', async () => {
  const ctx = setupWithUsers();
  for (const path of [
    '/files/leiter/..%2F..%2Fwaegwiiser.db',
    '/files/leiter/x.webp',
    '/files/other/a',
  ]) {
    assert.equal((await ctx.request(path)).status, 404, path);
  }
});

test('an upload without a file is refused', async () => {
  const ctx = setupWithUsers();
  const id = await leiter(ctx);
  const form = new FormData();
  form.append('file', 'not a file');
  const res = await ctx.as(WOELFE, `/api/admin/leiter/${id}/photo`, { method: 'PUT', body: form });
  assert.equal(res.status, 400);
});
