import { isIOS } from './ui';

/** Image helpers: decoding, resizing, transparency detection, background removal, auto-crop. */

export async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(blob);
  } catch {
    // Fallback for formats createImageBitmap rejects (e.g. HEIC in some browsers)
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    await img.decode();
    return img;
  }
}

function dims(src: ImageBitmap | HTMLImageElement) {
  return 'naturalWidth' in src ? { w: src.naturalWidth, h: src.naturalHeight } : { w: src.width, h: src.height };
}

function canvasToBlob(c: HTMLCanvasElement, type = 'image/png', quality = 0.9): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht erzeugt werden'))), type, quality));
}

/** Scale an image down so its longer side is at most `max`. */
export async function resize(blob: Blob, max: number, type = 'image/jpeg', quality = 0.88): Promise<Blob> {
  const src = await loadBitmap(blob);
  const { w, h } = dims(src);
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s);
  c.height = Math.round(h * s);
  const ctx = c.getContext('2d')!;
  if (type === 'image/jpeg') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return canvasToBlob(c, type, quality);
}

/** True if the image already has a transparent background (a sticker / cut-out). */
export async function hasTransparency(blob: Blob): Promise<boolean> {
  if (!/png|webp|gif/.test(blob.type)) return false;
  const src = await loadBitmap(blob);
  const { w, h } = dims(src);
  const s = Math.min(1, 200 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 16) clear++;
  return clear / (data.length / 4) > 0.03;
}

/** Crop to the non-transparent area, with a small margin. Also caps the size. */
export async function autoCrop(blob: Blob, max = 1200): Promise<Blob> {
  const src = await loadBitmap(blob);
  const { w, h } = dims(src);
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s);
  c.height = Math.round(h * s);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return canvasToBlob(c); // fully transparent: keep as is
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(width - 1, x1 + pad);
  y1 = Math.min(height - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return canvasToBlob(out);
}

export type Progress = (label: string, fraction: number) => void;

/** iPhones have little memory for a browser tab: use the small model and smaller images there. */
const lowMemory = () => isIOS() || navigator.maxTouchPoints > 1;

/** Remove the background in the browser. The model downloads once, then is cached. */
export async function removeBackground(blob: Blob, onProgress?: Progress): Promise<Blob> {
  const { removeBackground } = await import('@imgly/background-removal');
  // Downscale first: faster, and plenty of detail for a wardrobe sticker.
  const input = await resize(blob, lowMemory() ? 1024 : 1600, 'image/jpeg', 0.92);
  const out = await removeBackground(input, {
    model: lowMemory() ? 'isnet_quint8' : 'isnet_fp16',
    output: { format: 'image/png' },
    progress: (key, current, total) => {
      if (!onProgress || !total) return;
      const label = key.startsWith('fetch') ? 'Lade Freistell-Modell (einmalig)' : 'Stelle frei';
      onProgress(label, current / total);
    },
  });
  return autoCrop(out);
}

/** Prepare an uploaded clothing image: keep stickers, cut out everything else. */
export async function prepareItemImage(file: Blob, onProgress?: Progress) {
  if (await hasTransparency(file)) {
    return { image: await autoCrop(file), original: undefined as Blob | undefined, wasSticker: true };
  }
  const original = await resize(file, lowMemory() ? 1200 : 1600);
  const image = await removeBackground(file, onProgress);
  return { image, original, wasSticker: false };
}
