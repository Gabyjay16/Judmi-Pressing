export interface ProcessedPhotoResult {
  normalUrl: string;
  hdUrl: string;
  storedInIdb: boolean;
  hasHd: boolean;
}

export const UPLOAD_CONCURRENCY = 4;

export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
    } catch {
      resolve(null);
    }
  });
}

async function drawResizedBlob(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): Promise<Blob | null> {
  const width = img.naturalWidth || img.width || maxDimension;
  const height = img.naturalHeight || img.height || maxDimension;
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const blob = await canvasToBlob(canvas, quality);
  // Release GPU/backing-store memory immediately for 100+ batch stability
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

async function fetchAsBlob(src: string): Promise<Blob | null> {
  try {
    const res = await fetch(src);
    return res.ok ? await res.blob() : null;
  } catch {
    return null;
  }
}

async function uploadBlobToSite(
  photoId: string,
  variant: 'normal' | 'hd',
  blob: Blob
): Promise<string> {
  const endpoint = `/api/photos/${encodeURIComponent(photoId)}/${variant}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': blob.type || 'image/jpeg',
    },
    body: blob,
  });
  if (!res.ok) {
    throw new Error(`Failed to upload ${variant} photo`);
  }
  const data = (await res.json()) as { url?: string };
  return data.url || endpoint;
}

async function uploadDualBlobsToSite(
  photoId: string,
  normalBlob: Blob,
  hdBlob: Blob
): Promise<ProcessedPhotoResult> {
  const [normalUrl, hdUrl] = await Promise.all([
    uploadBlobToSite(photoId, 'normal', normalBlob),
    uploadBlobToSite(photoId, 'hd', hdBlob),
  ]);
  return {
    normalUrl,
    hdUrl,
    storedInIdb: false,
    hasHd: true,
  };
}

/**
 * Generates a fast 75% quality normal-resolution blob for default grid display
 * and uploads both 75% preview and 100% HD image directly to the site server.
 */
export async function processImageSource(
  src: string,
  photoId: string
): Promise<ProcessedPhotoResult> {
  try {
    const img = await loadImage(src);
    const normalBlob = await drawResizedBlob(img, 720, 0.75);
    const hdBlob = (await drawResizedBlob(img, 4096, 1.0)) ?? normalBlob;

    if (normalBlob && hdBlob) {
      return await uploadDualBlobsToSite(photoId, normalBlob, hdBlob);
    }
  } catch {
    // Fallback below
  }

  const fallbackBlob = await fetchAsBlob(src);
  if (fallbackBlob) {
    return await uploadDualBlobsToSite(photoId, fallbackBlob, fallbackBlob);
  }

  return { normalUrl: src, hdUrl: src, storedInIdb: false, hasHd: true };
}

/**
 * Streams an uploaded File via an ephemeral Object URL (zero giant base64 strings),
 * creates a 75% preview JPEG blob, uploads both 75% and 100% original File to the
 * site server, and revokes the temporary Object URL immediately.
 */
export async function processUploadedFile(
  file: File,
  photoId: string
): Promise<ProcessedPhotoResult> {
  const tempUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(tempUrl);
    const normalBlob = await drawResizedBlob(img, 720, 0.75);
    const previewBlob = normalBlob ?? file;
    return await uploadDualBlobsToSite(photoId, previewBlob, file);
  } catch {
    return await uploadDualBlobsToSite(photoId, file, file);
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

export async function composeTwinPhoto(
  leftSrc: string,
  rightSrc: string,
  photoId: string
): Promise<ProcessedPhotoResult> {
  try {
    const [leftImg, rightImg] = await Promise.all([loadImage(leftSrc), loadImage(rightSrc)]);

    const renderTwinBlob = async (
      panelWidth: number,
      panelHeight: number,
      gap: number,
      quality: number
    ): Promise<Blob | null> => {
      const canvas = document.createElement('canvas');
      canvas.width = panelWidth * 2 + gap;
      canvas.height = panelHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        canvas.width = 0;
        canvas.height = 0;
        return null;
      }

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const drawContain = (img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) => {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const scale = Math.min(dw / iw, dh / ih);
        const rw = iw * scale;
        const rh = ih * scale;
        const rx = dx + (dw - rw) / 2;
        const ry = dy + (dh - rh) / 2;
        ctx.drawImage(img, rx, ry, rw, rh);
      };

      drawContain(leftImg, 0, 0, panelWidth, panelHeight);
      drawContain(rightImg, panelWidth + gap, 0, panelWidth, panelHeight);
      const blob = await canvasToBlob(canvas, quality);
      canvas.width = 0;
      canvas.height = 0;
      return blob;
    };

    const normalBlob = await renderTwinBlob(420, 520, 8, 0.75);
    const hdBlob = (await renderTwinBlob(1080, 1350, 16, 1.0)) ?? normalBlob;

    if (normalBlob && hdBlob) {
      return await uploadDualBlobsToSite(photoId, normalBlob, hdBlob);
    }
  } catch {
    // Fallback below
  }

  return processImageSource(leftSrc, photoId);
}
