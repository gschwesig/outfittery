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

/** Where a cut-out sits in its original image, in the original's pixels: [x, y, width, height]. */
export type Box = [number, number, number, number];

/** Crop to the non-transparent area, with a small margin. Also caps the size. Returns where the crop sits in the input. */
export async function autoCropBox(blob: Blob, max = 1200): Promise<{ image: Blob; box: Box }> {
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
  if (x1 < 0) return { image: await canvasToBlob(c), box: [0, 0, w, h] }; // fully transparent: keep as is
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(width - 1, x1 + pad);
  y1 = Math.min(height - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return { image: await canvasToBlob(out), box: [x0 / s, y0 / s, out.width / s, out.height / s] };
}

export async function autoCrop(blob: Blob, max = 1200): Promise<Blob> {
  return (await autoCropBox(blob, max)).image;
}

/**
 * Drop small specks the model kept from the background: every patch that is not connected to the item
 * and much smaller than its largest part. Similar-sized parts (a pair of shoes) stay.
 */
async function dropSpecks(blob: Blob): Promise<Blob> {
  const src = await loadBitmap(blob);
  const { w, h } = dims(src);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const a = img.data;
  const label = new Int32Array(w * h);
  const sizes = [0];
  const stack = new Int32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (label[start] || a[start * 4 + 3] <= 24) continue;
    const id = sizes.length;
    let size = 0, top = 0;
    stack[top++] = start;
    label[start] = id;
    while (top) {
      const p = stack[--top];
      size++;
      const x = p % w;
      const n = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w];
      for (const q of n) {
        if (q < 0 || q >= w * h || label[q] || a[q * 4 + 3] <= 24) continue;
        label[q] = id;
        stack[top++] = q;
      }
    }
    sizes.push(size);
  }
  const largest = Math.max(0, ...sizes);
  const keep = sizes.map((s) => s >= largest * 0.05);
  let changed = false;
  for (let p = 0; p < w * h; p++) {
    if (label[p] && !keep[label[p]]) { a[p * 4 + 3] = 0; changed = true; }
  }
  if (!changed) return blob;
  ctx.putImageData(img, 0, 0);
  return canvasToBlob(c);
}

export type Progress = (label: string, fraction: number) => void;

/** iPhones have little memory for a browser tab: use smaller images there. */
const lowMemory = () => isIOS() || navigator.maxTouchPoints > 1;

/**
 * Cut the item out of an image in the browser, at the image's own size (not cropped).
 * The model downloads once, then is cached. All devices use the fp16 model: the 8-bit one
 * the iPhone used before lost parts of the clothes and kept bits of the background.
 */
export async function cutout(base: Blob, onProgress?: Progress): Promise<Blob> {
  const { removeBackground } = await import('@imgly/background-removal');
  const out = await removeBackground(base, {
    model: 'isnet_fp16',
    output: { format: 'image/png' },
    progress: (key, current, total) => {
      if (!onProgress || !total) return;
      const label = key.startsWith('fetch') ? 'Lade Freistell-Modell (einmalig)' : 'Stelle frei';
      onProgress(label, current / total);
    },
  });
  return dropSpecks(out);
}

/** Prepare an uploaded clothing image: keep stickers, cut out everything else. */
export async function prepareItemImage(file: Blob, onProgress?: Progress) {
  if (await hasTransparency(file)) {
    return { image: await autoCrop(file), original: undefined as Blob | undefined, box: undefined as Box | undefined, wasSticker: true };
  }
  // One base image for the original and the model, so the cut-out lines up with the original for touching up.
  const original = await resize(file, lowMemory() ? 1200 : 1600);
  const { image, box } = await autoCropBox(await cutout(original, onProgress));
  return { image, original, box, wasSticker: false };
}

/** Rotate by quarter turns: 1 = 90° to the right, -1 = 90° to the left. JPEGs stay JPEGs, everything else becomes PNG. */
async function rotateBlob(blob: Blob, turns: number): Promise<{ blob: Blob; w: number; h: number }> {
  const src = await loadBitmap(blob);
  const { w, h } = dims(src);
  const q = ((turns % 4) + 4) % 4;
  const c = document.createElement('canvas');
  c.width = q % 2 ? h : w;
  c.height = q % 2 ? w : h;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((q * Math.PI) / 2);
  ctx.drawImage(src, -w / 2, -h / 2);
  const jpeg = blob.type === 'image/jpeg';
  return { blob: await canvasToBlob(c, jpeg ? 'image/jpeg' : 'image/png', 0.92), w, h };
}

/** Where a box ends up after turning a w × h image by quarter turns (see rotateBlob). */
export function rotateBox([x, y, bw, bh]: Box, w: number, h: number, turns: number): Box {
  const q = ((turns % 4) + 4) % 4;
  if (q === 1) return [h - y - bh, x, bh, bw];
  if (q === 2) return [w - x - bw, h - y - bh, bw, bh];
  if (q === 3) return [y, w - x - bw, bh, bw];
  return [x, y, bw, bh];
}

/** Turn an item's cut-out and original together, so touching up still lines up. */
export async function rotateItem<T extends { image: Blob; original?: Blob; box?: Box }>(
  item: T, turns: number,
): Promise<{ image: Blob; original?: Blob; box?: Box }> {
  const image = (await rotateBlob(item.image, turns)).blob;
  if (!item.original) return { image, original: undefined, box: item.box };
  const o = await rotateBlob(item.original, turns);
  return { image, original: o.blob, box: item.box && rotateBox(item.box, o.w, o.h, turns) };
}
