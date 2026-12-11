/**
 * An image produced by `npm run images:optimize`: one WebP file per width,
 * named `<src>-<width>.webp`. `width` and `height` are the intrinsic size of the
 * source, used for the `width`/`height` attributes so the layout doesn't shift.
 */
export interface ResponsiveImage {
  src: string;
  widths: readonly number[];
  width: number;
  height: number;
}

export function imageSrcset(image: ResponsiveImage): string {
  return image.widths.map((w) => `${image.src}-${w}.webp ${w}w`).join(', ');
}

/** The largest variant, used as the plain `src` fallback. */
export function imageSrc(image: ResponsiveImage): string {
  return `${image.src}-${image.widths[image.widths.length - 1]}.webp`;
}
