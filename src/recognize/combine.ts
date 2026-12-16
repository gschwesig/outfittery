import { COLOURS } from './labels.ts';
import type { ColourId } from './colour.ts';
import embeddings from './embeddings.json' with { type: 'json' };

/** Colour from both sources: the pixels (exact hue, but fooled by prints and shadows) and the model (sees the whole item). */
export function combineColours(
  imageEmbed: Float32Array,
  pixelShares: { id: ColourId; share: number }[],
  vecs: Float32Array[] = colourVecs(),
  scale = 30, // tuned with scripts/eval-recognition.ts
): { id: string; score: number }[] {
  const sims = vecs.map((v) => v.reduce((s, x, i) => s + x * imageEmbed[i], 0));
  const max = Math.max(...sims);
  // A soft scale: the model's opinion counts, but doesn't drown out a clear majority of pixels
  const exp = sims.map((s) => Math.exp(scale * (s - max)));
  const sum = exp.reduce((a, b) => a + b, 0);
  const share = new Map<string, number>(pixelShares.map((p) => [p.id, p.share]));
  return COLOURS.map((c, i) => ({ id: c.id, score: 0.5 * (exp[i] / sum) + 0.5 * (share.get(c.id) ?? 0) }))
    .sort((a, b) => b.score - a.score);
}

let cached: Float32Array[] | undefined;
export function unpack(p: { dim: number; data: string }): Float32Array[] {
  const bin = atob(p.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const all = new Float32Array(bytes.buffer);
  return Array.from({ length: all.length / p.dim }, (_, i) => all.subarray(i * p.dim, (i + 1) * p.dim));
}
const colourVecs = () => (cached ??= unpack(embeddings.colours));
