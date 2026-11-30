export interface ProcessedPhotoResult {
  normalUrl: string;
  hdUrl?: string;
  storedInIdb: boolean;
  hasHd: boolean;
}

export const UPLOAD_CONCURRENCY = 4;
const BG_UPLOAD_CONCURRENCY = 2;

// Instant in-memory preview cache so background-uploaded photos render immediately with zero 404s
const instantPreviewCache = new Map<string, string>();
const inflightUploads = new Map<string, Promise<void>>();
const inflightPhotoIds = new Set<string>();
const uploadListeners = new Set<(pendingCount: number) => void>();

function notifyUploadListeners() {
  const count = inflightPhotoIds.size;
  uploadListeners.forEach((cb) => cb(count));
}

export function subscribePendingUploads(cb: (pendingCount: number) => void): () => void {
  uploadListeners.add(cb);
  cb(inflightPhotoIds.size);
  return () => {
    uploadListeners.delete(cb);
  };
}

export function getInstantPreviewUrl(src: string): string | null {
  return instantPreviewCache.get(src) ?? null;
}

export function waitForPhotoUpload(src: string): Promise<void> | null {
  return inflightUploads.get(src) ?? null;
}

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
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const blob = await canvasToBlob(canvas, quality);
  // Release GPU/backing-store memory immediately for 100+ batch stability
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

/**
 * Single-pass hardware decode + scale (never decodes the compressed JPEG twice).
 * Uses OffscreenCanvas.convertToBlob when available to keep JPEG encoding off the UI thread.
 */
async function fastResizeBlob(
  blob: Blob,
  maxDimension: number,
  quality: number
): Promise<Blob> {
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(blob);
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const targetW = Math.max(1, Math.round(bitmap.width * scale));
      const targetH = Math.max(1, Math.round(bitmap.height * scale));

      if (typeof OffscreenCanvas !== 'undefined') {
        const off = new OffscreenCanvas(targetW, targetH);
        const ctx = off.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          bitmap.close();
          bitmap = null;
          return await off.convertToBlob({ type: 'image/jpeg', quality });
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        bitmap.close();
        bitmap = null;
        const out = await canvasToBlob(canvas, quality);
        canvas.width = 0;
        canvas.height = 0;
        if (out) return out;
      } else {
        canvas.width = 0;
        canvas.height = 0;
      }
    } catch {
      // Fallback below
    } finally {
      if (bitmap) bitmap.close();
    }
  }

  const tempUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImage(tempUrl);
    return (await drawResizedBlob(img, maxDimension, quality)) ?? blob;
  } catch {
    return blob;
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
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

// Concurrency limiter for background fast uploads so rapid snapping never saturates mobile connections
let activeBgUploads = 0;
const bgUploadQueue: Array<() => void> = [];

function runInUploadQueue(task: () => Promise<void>): Promise<void> {
  return new Promise((resolve) => {
    const start = () => {
      activeBgUploads += 1;
      void task().finally(() => {
        activeBgUploads = Math.max(0, activeBgUploads - 1);
        const next = bgUploadQueue.shift();
        if (next) next();
        resolve();
      });
    };

    if (activeBgUploads < BG_UPLOAD_CONCURRENCY) {
      start();
    } else {
      bgUploadQueue.push(start);
    }
  });
}

/**
 * Registers a captured Blob for instant (<5ms) UI display and confirmation beep.
 * Any needed compression + server upload runs cleanly inside the background queue.
 */
export function queueFastBlobInstant(
  blob: Blob,
  photoId: string,
  options?: { resizeMaxDim?: number; resizeQuality?: number }
): ProcessedPhotoResult {
  const normalUrl = `/api/photos/${encodeURIComponent(photoId)}/normal`;
  const previewUrl = URL.createObjectURL(blob);
  instantPreviewCache.set(normalUrl, previewUrl);

  const maxDim = options?.resizeMaxDim ?? 840;
  const quality = options?.resizeQuality ?? 0.65;

  inflightPhotoIds.add(photoId);

  const uploadTask = runInUploadQueue(async () => {
    const uploadBlob =
      blob.size > 110_000 ? await fastResizeBlob(blob, maxDim, quality) : blob;
    try {
      await uploadBlobToSite(photoId, 'normal', uploadBlob);
    } catch {
      // Retry once after brief delay if transient network blip
      await new Promise((r) => window.setTimeout(r, 1200));
      await uploadBlobToSite(photoId, 'normal', uploadBlob).catch(() => undefined);
    }
  }).finally(() => {
    inflightUploads.delete(normalUrl);
    inflightPhotoIds.delete(photoId);
    notifyUploadListeners();
  });

  inflightUploads.set(normalUrl, uploadTask);
  notifyUploadListeners();

  return {
    normalUrl,
    hdUrl: undefined,
    storedInIdb: false,
    hasHd: false,
  };
}

/**
 * Registers a Full HD captured Blob for instant (<5ms) UI display + confirmation beep,
 * then builds the 75% preview and uploads both normal + 100% Full HD variants cleanly
 * in the background queue without blocking the shutter or HD toggle.
 */
export function queueHdBlobInstant(
  blob: Blob,
  photoId: string,
  precomputedNormalBlob?: Blob
): ProcessedPhotoResult {
  const normalUrl = `/api/photos/${encodeURIComponent(photoId)}/normal`;
  const hdUrl = `/api/photos/${encodeURIComponent(photoId)}/hd`;
  const previewUrl = URL.createObjectURL(blob);
  instantPreviewCache.set(normalUrl, previewUrl);
  instantPreviewCache.set(hdUrl, previewUrl);
  inflightPhotoIds.add(photoId);

  const uploadTask = runInUploadQueue(async () => {
    const previewBlob = precomputedNormalBlob ?? (await fastResizeBlob(blob, 720, 0.75));
    try {
      await Promise.all([
        uploadBlobToSite(photoId, 'normal', previewBlob),
        uploadBlobToSite(photoId, 'hd', blob),
      ]);
    } catch {
      await new Promise((r) => window.setTimeout(r, 1200));
      await Promise.all([
        uploadBlobToSite(photoId, 'normal', previewBlob).catch(() => undefined),
        uploadBlobToSite(photoId, 'hd', blob).catch(() => undefined),
      ]);
    }
  }).finally(() => {
    inflightUploads.delete(normalUrl);
    inflightUploads.delete(hdUrl);
    inflightPhotoIds.delete(photoId);
    notifyUploadListeners();
  });

  inflightUploads.set(normalUrl, uploadTask);
  inflightUploads.set(hdUrl, uploadTask);
  notifyUploadListeners();

  return {
    normalUrl,
    hdUrl,
    storedInIdb: false,
    hasHd: true,
  };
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
 * Saves either:
 * - Fast mode (saveHd = false): returns in <5ms with instant preview and performs any needed
 *   downscaling + upload in the background so every shot saves instantly with zero variance, or
 * - Full HD mode (saveHd = true): when background=true (Camera), queues instant preview + beep
 *   and uploads 75% preview + 100% Full HD in background so user can uncheck HD and keep snapping;
 *   when background=false (Gallery Upload), awaits upload so the batch status bar stays accurate.
 */
export async function processCapturedBlob(
  blob: Blob,
  photoId: string,
  saveHd = true,
  options?: { background?: boolean }
): Promise<ProcessedPhotoResult> {
  if (!saveHd) {
    return queueFastBlobInstant(blob, photoId, { resizeMaxDim: 840, resizeQuality: 0.65 });
  }

  if (options?.background) {
    return queueHdBlobInstant(blob, photoId);
  }

  const previewBlob = await fastResizeBlob(blob, 720, 0.75);
  return await uploadDualBlobsToSite(photoId, previewBlob, blob);
}

/**
 * Processes an existing image URL/data URL (e.g. Studio presets) in fast or Full HD mode.
 */
export async function processImageSource(
  src: string,
  photoId: string,
  saveHd = true,
  options?: { background?: boolean }
): Promise<ProcessedPhotoResult> {
  const originalBlob = await fetchAsBlob(src);
  if (originalBlob) {
    return await processCapturedBlob(originalBlob, photoId, saveHd, options);
  }

  try {
    const img = await loadImage(src);
    if (!saveHd) {
      const fastBlob = await drawResizedBlob(img, 840, 0.65);
      if (fastBlob) {
        return queueFastBlobInstant(fastBlob, photoId);
      }
    } else {
      const normalBlob = await drawResizedBlob(img, 720, 0.75);
      const hdBlob = (await drawResizedBlob(img, 4096, 1.0)) ?? normalBlob;

      if (normalBlob && hdBlob) {
        if (options?.background) {
          return queueHdBlobInstant(hdBlob, photoId);
        }
        return await uploadDualBlobsToSite(photoId, normalBlob, hdBlob);
      }
    }
  } catch {
    // Fallback below
  }

  return {
    normalUrl: src,
    hdUrl: saveHd ? src : undefined,
    storedInIdb: false,
    hasHd: saveHd,
  };
}

/**
 * Streams a gallery-uploaded File via an ephemeral Object URL (zero giant base64 strings),
 * creates a 75% preview JPEG blob, and uploads both 75% and 100% original Full HD File
 * to the site server.
 */
export async function processUploadedFile(
  file: File,
  photoId: string
): Promise<ProcessedPhotoResult> {
  return processCapturedBlob(file, photoId, true, { background: false });
}

export async function composeTwinPhoto(
  leftSource: string | Blob,
  rightSource: string | Blob,
  photoId: string,
  saveHd = true,
  options?: { background?: boolean }
): Promise<ProcessedPhotoResult> {
  const leftUrl = typeof leftSource === 'string' ? leftSource : URL.createObjectURL(leftSource);
  const rightUrl = typeof rightSource === 'string' ? rightSource : URL.createObjectURL(rightSource);

  try {
    const [leftImg, rightImg] = await Promise.all([loadImage(leftUrl), loadImage(rightUrl)]);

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

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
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

    if (!saveHd) {
      const fastTwin = await renderTwinBlob(480, 600, 8, 0.65);
      if (fastTwin) {
        return queueFastBlobInstant(fastTwin, photoId);
      }
    } else {
      const maxSourceDim = Math.max(
        leftImg.naturalWidth || 1080,
        leftImg.naturalHeight || 1350,
        rightImg.naturalWidth || 1080,
        rightImg.naturalHeight || 1350
      );
      const hdPanelWidth = Math.min(2000, Math.max(1440, Math.round(maxSourceDim * 0.85)));
      const hdPanelHeight = Math.round(hdPanelWidth * 1.25);

      const normalBlob = await renderTwinBlob(420, 520, 8, 0.75);
      const hdBlob = (await renderTwinBlob(hdPanelWidth, hdPanelHeight, 24, 1.0)) ?? normalBlob;

      if (normalBlob && hdBlob) {
        if (options?.background) {
          return queueHdBlobInstant(hdBlob, photoId, normalBlob);
        }
        return await uploadDualBlobsToSite(photoId, normalBlob, hdBlob);
      }
    }
  } catch {
    // Fallback below
  } finally {
    if (typeof leftSource !== 'string') URL.revokeObjectURL(leftUrl);
    if (typeof rightSource !== 'string') URL.revokeObjectURL(rightUrl);
  }

  if (typeof leftSource !== 'string') {
    return processCapturedBlob(leftSource, photoId, saveHd, options);
  }
  return processImageSource(leftSource, photoId, saveHd, options);
}
