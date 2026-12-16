import { KINDS, COLOURS, suggestName, type Kind, type Colour } from './labels';
import { colourShares } from './colour';
import { combineColours, unpack } from './combine';
import embeddings from './embeddings.json';
import type { Category } from '../db';

/**
 * Recognises what a cut-out shows, on the device: kind of item (Bluse, Jeans …), category, colour and a name.
 * Uses the image half of Marqo-FashionSigLIP (4-bit, about 61 MB, downloaded once and cached by the browser);
 * the words it compares against were embedded ahead of time (scripts/embed-labels.ts).
 * Everything it returns is a suggestion for the user to confirm.
 */

const MODEL = embeddings.model;
const DTYPE = 'q4'; // checked with scripts/eval-recognition.ts: as accurate as full precision, a sixth of the size

export interface Recognition {
  /** Most likely kinds, best first; the alternatives include another category. */
  kinds: Kind[];
  category: Category;
  colour?: Colour;
  name: string;
}

export type Progress = (label: string, fraction: number) => void;

type Loaded = { model: any; processor: any; RawImage: any };
let loading: Promise<Loaded> | undefined;

async function load(onProgress?: Progress): Promise<Loaded> {
  const t = await import('@huggingface/transformers');
  t.env.allowLocalModels = false;
  const progress_callback = (p: any) => {
    if (p.status === 'progress' && p.file?.endsWith('.onnx')) onProgress?.('Lade Erkennung (einmalig)', (p.progress ?? 0) / 100);
  };
  const [model, processor] = await Promise.all([
    t.SiglipVisionModel.from_pretrained(MODEL, { dtype: DTYPE, progress_callback }),
    t.AutoProcessor.from_pretrained(MODEL),
  ]);
  return { model, processor, RawImage: t.RawImage };
}

let kindVecs: Float32Array[] | undefined;

/** Draw the cut-out small: pixels for the colour, and on white for the model (it doesn't know transparency). */
async function prepare(image: Blob) {
  const bmp = await createImageBitmap(image);
  const s = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * s));
  c.height = Math.max(1, Math.round(bmp.height * s));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const shares = colourShares(ctx.getImageData(0, 0, c.width, c.height).data, 2);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  return { canvas: c, shares };
}

export async function recognize(image: Blob, onProgress?: Progress): Promise<Recognition> {
  loading ??= load(onProgress).catch((err) => { loading = undefined; throw err; });
  const { model, processor, RawImage } = await loading;
  onProgress?.('Erkenne das Teil', 1);
  const { canvas, shares } = await prepare(image);
  const { image_embeds } = await model(await processor(RawImage.fromCanvas(canvas)));
  const v = image_embeds.normalize().data as Float32Array;

  kindVecs ??= unpack(embeddings.kinds);
  const ranked = KINDS.map((k, i) => ({ k, s: kindVecs![i].reduce((sum, x, d) => sum + x * v[d], 0) })).sort((a, b) => b.s - a.s);
  // The best two, plus the best from another category if they share one: a wrong category is the costlier mistake.
  const kinds = [ranked[0].k, ranked[1].k];
  if (kinds[1].cat === kinds[0].cat) {
    const other = ranked.find((r) => r.k.cat !== kinds[0].cat);
    if (other) kinds.push(other.k);
  }

  const colourId = combineColours(v, shares)[0]?.id;
  const colour = COLOURS.find((c) => c.id === colourId);
  return { kinds, category: kinds[0].cat, colour, name: suggestName(kinds[0], colour) };
}

/** Free the model's memory (the iPhone has little to spare next to the cut-out model). */
export async function releaseRecognizer() {
  const l = loading;
  loading = undefined;
  if (l) (await l.catch(() => undefined))?.model.dispose?.();
}
