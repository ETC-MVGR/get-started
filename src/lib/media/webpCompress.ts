export interface CompressedWebpResult {
  blob: Blob;
  width: number;
  height: number;
  bytes: number;
  mimeType: string;
}

const ALLOWED_INPUT_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/avif',
]);

export async function compressImageToWebp(
  file: File,
  options: { maxWidth?: number; quality?: number; maxBytes?: number } = {},
): Promise<CompressedWebpResult> {
  const { maxWidth = 1400, quality = 0.82, maxBytes = 1_500_000 } = options;

  if (!ALLOWED_INPUT_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a PNG, JPEG, WebP, or AVIF image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Source image must be smaller than 10 MB.');
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Could not encode WebP image.'));
        },
        'image/webp',
        quality,
      );
    });

    if (blob.size > maxBytes) {
      throw new Error('Compressed image still exceeds 1.5 MB. Try a smaller image.');
    }

    return {
      blob,
      width,
      height,
      bytes: blob.size,
      mimeType: 'image/webp',
    };
  } finally {
    bitmap.close();
  }
}
