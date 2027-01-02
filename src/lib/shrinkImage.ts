/**
 * Re-encodes an image in the browser when it is larger than the upload limit
 * (4 MB, below Vercel's 4.5 MB request cap): scales it to at most 2400 px on
 * the long side and saves it as WebP. Smaller files and GIFs pass unchanged.
 */
export async function shrinkImage(file: File, limit = 4 * 1024 * 1024): Promise<File> {
  if (file.size <= limit || file.type === 'image/gif' || !file.type.startsWith('image/')) return file;
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  for (let quality = 0.85; ; quality -= 0.15) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/webp', quality));
    if (blob && (blob.size <= limit || quality < 0.5)) {
      bitmap.close();
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
    }
    if (quality < 0.5) scale *= 0.75;
  }
}
