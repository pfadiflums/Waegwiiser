// Leitungsteam photos: validated by decoding (not by the client's MIME type), square-cropped,
// WebP at two sizes, every bit of metadata (EXIF incl. GPS, XMP, IPTC, ICC) dropped.
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { fail } from './http.ts';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_WIDTHS = [320, 640] as const;
const MAX_INPUT_PIXELS = 40_000_000;

/** Returns one WebP buffer per width. Throws a 4xx JSON error for anything but JPEG/PNG/WebP. */
export async function processLeiterPhoto(input: Uint8Array) {
  let format: string | undefined;
  try {
    format = (await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()).format;
  } catch {
    format = undefined;
  }
  if (format === 'heif') {
    // Prebuilt sharp/libvips decodes HEIF only with AV1 (AVIF), not iPhone HEIC (HEVC).
    fail(
      415,
      'unsupported_image',
      'HEIC-Fotos (iPhone) können wir nicht verarbeiten. Bitte das Foto als JPEG hochladen.',
    );
  }
  if (format !== 'jpeg' && format !== 'png' && format !== 'webp') {
    fail(415, 'unsupported_image', 'Bitte ein Foto als JPEG, PNG oder WebP hochladen.');
  }
  // rotate() applies the EXIF orientation before the metadata is dropped (sharp keeps none by
  // default: no withMetadata/keepExif here, on purpose).
  const base = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
  return Promise.all(
    PHOTO_WIDTHS.map(async (width) => ({
      width,
      data: await base
        .clone()
        .resize(width, width, { fit: 'cover', position: 'attention' })
        .webp({ quality: 80 })
        .toBuffer(),
    })),
  );
}

/** Writes the files under a new random key (`leiter/<uuid>`) and returns the key. */
export async function storeLeiterPhoto(
  uploadsDir: string,
  files: Awaited<ReturnType<typeof processLeiterPhoto>>,
) {
  const key = `leiter/${randomUUID()}`;
  await mkdir(join(uploadsDir, 'leiter'), { recursive: true });
  await Promise.all(files.map((f) => writeFile(photoPath(uploadsDir, key, f.width), f.data)));
  return key;
}

/** Best effort: a leftover file is harmless, a failed delete must not fail the request. */
export async function deletePhoto(uploadsDir: string, key: string | null) {
  if (!key) return;
  await Promise.all(
    PHOTO_WIDTHS.map((w) =>
      rm(photoPath(uploadsDir, key, w), { force: true }).catch((err) =>
        console.error(`Could not delete photo ${key}-${w}`, err),
      ),
    ),
  );
}

export const photoPath = (uploadsDir: string, key: string, width: number) =>
  join(uploadsDir, `${key}-${width}.webp`);

/** `{ src, srcset }` for an <img>, served from /files with immutable caching. */
export function photoUrls(apiOrigin: string, key: string | null) {
  if (!key) return null;
  const url = (w: number) => `${apiOrigin}/files/${key}-${w}.webp`;
  return {
    src: url(PHOTO_WIDTHS[1]),
    srcset: PHOTO_WIDTHS.map((w) => `${url(w)} ${w}w`).join(', '),
  };
}
