const MAX_EDGE = 2048;

/**
 * Re-encodes a picked photo as a JPEG of at most 2048 px before upload: phone photos are often
 * over the API's 5 MB limit, and the API cannot decode HEIC. If the browser cannot decode the
 * file either, the original goes up and the API answers with a clear message.
 */
export async function prepareUpload(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9),
  );
  return blob ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file;
}

/** For the file input: iOS then hands over JPEG instead of HEIC. */
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
