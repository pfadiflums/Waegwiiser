// Converts PNG/JPEG images to responsive WebP variants.
//
//   npm run images:optimize                  # every PNG/JPEG under public/assets/images
//   npm run images:optimize -- path/to/a.png # only the given files or folders
//
// For `photo.png` (3000 px wide) it writes `photo-640.webp`, `photo-1024.webp`,
// `photo-1600.webp` and `photo-1920.webp` next to it. It never upscales: a source
// narrower than 1920 px also gets a variant at its own width. The source file is
// kept; delete it once the component points to the WebP files.
//
// At the end it prints the widths and the intrinsic size of each image, which is
// what the component needs for `srcset`, `width` and `height`.

import { readdir, stat } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import sharp from 'sharp';

const WIDTHS = [640, 1024, 1600, 1920];
const QUALITY = 78;
const DEFAULT_ROOT = 'public/assets/images';
const SOURCE_EXT = new Set(['.png', '.jpg', '.jpeg']);

async function collect(path) {
  const info = await stat(path);
  if (info.isFile()) return SOURCE_EXT.has(extname(path).toLowerCase()) ? [path] : [];
  const entries = await readdir(path, { withFileTypes: true });
  const nested = await Promise.all(entries.map((e) => collect(join(path, e.name))));
  return nested.flat();
}

function targetWidths(sourceWidth) {
  const widths = WIDTHS.filter((w) => w < sourceWidth);
  if (sourceWidth <= WIDTHS.at(-1)) widths.push(sourceWidth);
  return widths;
}

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} kB`;

async function optimize(file) {
  const { width, height } = await sharp(file).metadata();
  const base = file.slice(0, -extname(file).length);
  const widths = targetWidths(width);
  const sizes = [];
  for (const w of widths) {
    const out = `${base}-${w}.webp`;
    const { size } = await sharp(file)
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: QUALITY, effort: 6, smartSubsample: true })
      .toFile(out);
    sizes.push(`${w}w ${kb(size)}`);
  }
  const url = '/' + relative('public', base).split(sep).join('/');
  console.log(`${file} (${kb((await stat(file)).size)})`);
  console.log(`  ${sizes.join(', ')}`);
  console.log(
    `  { src: '${url}', widths: [${widths.join(', ')}], width: ${width}, height: ${height} }`,
  );
}

const args = process.argv.slice(2);
const files = (await Promise.all((args.length ? args : [DEFAULT_ROOT]).map(collect))).flat();
if (!files.length) console.log('No PNG/JPEG files found.');
for (const file of files) await optimize(file);
