export interface ImagePrecheckResult {
  base64Data: string;
  dataUrl: string;
  mimeType: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  wasCompressed: boolean;
  sha256: string;
  blurScore: number; // Laplacian variance (higher = sharper)
  estimatedBlur: 'SHARP' | 'SLIGHT_BLUR' | 'BLURRED';
  brightnessMean: number; // 0..255
  estimatedLighting: 'ADEQUATE' | 'DIM' | 'HARSH_GLARE';
}

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const hashBuf = await globalThis.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode uploaded image.'));
    img.src = src;
  });
}

function computeSharpnessAndBrightness(img: HTMLImageElement): {
  blurScore: number;
  estimatedBlur: 'SHARP' | 'SLIGHT_BLUR' | 'BLURRED';
  brightnessMean: number;
  estimatedLighting: 'ADEQUATE' | 'DIM' | 'HARSH_GLARE';
} {
  const analysisMax = 320;
  const scale = Math.min(1, analysisMax / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(8, Math.round((img.naturalWidth || 1) * scale));
  const h = Math.max(8, Math.round((img.naturalHeight || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { blurScore: 0, estimatedBlur: 'SHARP', brightnessMean: 128, estimatedLighting: 'ADEQUATE' };
  }

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const gray = new Float32Array(w * h);
  let sumLum = 0;
  let blownOutPixels = 0;

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    gray[i] = lum;
    sumLum += lum;
    if (lum > 246) blownOutPixels += 1;
  }

  const brightnessMean = sumLum / (w * h);
  const blownRatio = blownOutPixels / (w * h);

  // Discrete 4-neighbor Laplacian variance
  let sumLap = 0;
  let sumLapSq = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const lap = -4 * gray[idx] + gray[idx - 1] + gray[idx + 1] + gray[idx - w] + gray[idx + w];
      sumLap += lap;
      sumLapSq += lap * lap;
      count += 1;
    }
  }

  const meanLap = count > 0 ? sumLap / count : 0;
  const blurScore = count > 0 ? Math.max(0, sumLapSq / count - meanLap * meanLap) : 0;

  const estimatedBlur: 'SHARP' | 'SLIGHT_BLUR' | 'BLURRED' =
    blurScore < 65 ? 'BLURRED' : blurScore < 160 ? 'SLIGHT_BLUR' : 'SHARP';

  const estimatedLighting: 'ADEQUATE' | 'DIM' | 'HARSH_GLARE' =
    brightnessMean < 55 ? 'DIM' : blownRatio > 0.18 || brightnessMean > 220 ? 'HARSH_GLARE' : 'ADEQUATE';

  return {
    blurScore: Math.round(blurScore),
    estimatedBlur,
    brightnessMean: Math.round(brightnessMean),
    estimatedLighting,
  };
}

/**
 * Compresses large field photographs (max 1600px edge, JPEG 0.82), runs a deterministic
 * Laplacian variance blur and luminance pre-check, and computes a SHA-256 content hash.
 */
export async function precheckAndCompressImage(file: File, maxEdge = 1600): Promise<ImagePrecheckResult> {
  const originalBuffer = await file.arrayBuffer();
  const originalSha = await computeSha256Hex(originalBuffer);
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);
    const quality = computeSharpnessAndBrightness(img);

    const needsResize = img.naturalWidth > maxEdge || img.naturalHeight > maxEdge || file.size > 1.8 * 1024 * 1024;
    if (!needsResize && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      const bytes = new Uint8Array(originalBuffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Data = btoa(binary);
      return {
        base64Data,
        dataUrl: `data:${file.type};base64,${base64Data}`,
        mimeType: file.type,
        originalSizeBytes: file.size,
        compressedSizeBytes: file.size,
        wasCompressed: false,
        sha256: originalSha,
        ...quality,
      };
    }

    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const targetH = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable for image compression.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const base64Data = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const compressedSizeBytes = Math.round((base64Data.length * 3) / 4);

    return {
      base64Data,
      dataUrl,
      mimeType: 'image/jpeg',
      originalSizeBytes: file.size,
      compressedSizeBytes,
      wasCompressed: true,
      sha256: originalSha,
      ...quality,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
