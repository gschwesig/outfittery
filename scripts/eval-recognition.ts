/**
 * Checks the recognition against labelled photos, for each quantisation of the image model.
 *   node scripts/eval-recognition.ts <folder with photos> <items.json>
 * items.json: [{ "f": "p000", "cat": "oberteile", "color": "Schwarz", "name": "…" }, …], photos as <f>.jpg
 */
import { AutoProcessor, RawImage, SiglipVisionModel } from '@huggingface/transformers';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KINDS, COLOURS } from '../src/recognize/labels.ts';
import { colourShares } from '../src/recognize/colour.ts';
import { combineColours } from '../src/recognize/combine.ts';

const [dir, list] = process.argv.slice(2);
const items = JSON.parse(readFileSync(list, 'utf8')) as { f: string; cat: string; color: string; name: string }[];
const emb = JSON.parse(readFileSync(new URL('../src/recognize/embeddings.json', import.meta.url), 'utf8'));
const unpack = (p: { dim: number; data: string }) => {
  const all = new Float32Array(Buffer.from(p.data, 'base64').buffer.slice(0));
  return Array.from({ length: all.length / p.dim }, (_, i) => all.subarray(i * p.dim, (i + 1) * p.dim));
};
const kindVecs = unpack(emb.kinds);
const colourVecs = unpack(emb.colours);
const dot = (a: Float32Array, b: Float32Array) => a.reduce((s, x, i) => s + x * b[i], 0);

const colourId = (de: string) => COLOURS.find((c) => c.de.toLowerCase() === de.toLowerCase())?.id ?? de.toLowerCase();

/** The photos are on a plain background: treat pixels like the corners as transparent, as a cut-out would be. */
function pseudoCutout(img: RawImage) {
  const rgba = img.rgba();
  const d = rgba.data as Uint8ClampedArray;
  const corner = [0, (rgba.width - 1) * 4].map((o) => [d[o], d[o + 1], d[o + 2]]);
  for (let p = 0; p < d.length; p += 4) {
    if (corner.some((c) => Math.abs(d[p] - c[0]) + Math.abs(d[p + 1] - c[1]) + Math.abs(d[p + 2] - c[2]) < 45)) d[p + 3] = 0;
  }
  return d;
}

const processor = await AutoProcessor.from_pretrained('Marqo/marqo-fashionSigLIP');
for (const dtype of (process.env.DTYPES ?? 'fp32,int8,q4,bnb4').split(',')) {
  const t0 = Date.now();
  const model = await SiglipVisionModel.from_pretrained('Marqo/marqo-fashionSigLIP', { dtype: dtype as any });
  let cat1 = 0, cat2 = 0, colModel = 0, colPixel = 0, n = 0;
  const rows: string[] = [];
  for (const it of items) {
    const img = await RawImage.read(join(dir, `${it.f}.jpg`));
    const { image_embeds } = await model(await processor(img));
    const v = image_embeds.normalize().data as Float32Array;
    const ranked = KINDS.map((k, i) => ({ k, s: dot(v, kindVecs[i]) })).sort((a, b) => b.s - a.s);
    const cats = [...new Set(ranked.map((r) => r.k.cat))];
    const colModelId = COLOURS.map((c, i) => ({ c, s: dot(v, colourVecs[i]) })).sort((a, b) => b.s - a.s)[0].c.id;
    const shares = colourShares(pseudoCutout(img), 4);
    const colPixelId = combineColours(v, shares)[0].id;
    const want = colourId(it.color);
    n++;
    if (cats[0] === it.cat) cat1++;
    if (cats.slice(0, 2).includes(it.cat as any)) cat2++;
    if (colModelId === want) colModel++;
    if (colPixelId === want) colPixel++;
    rows.push(`${it.f} ${it.name.padEnd(18)} ${it.cat.padEnd(11)} → ${ranked.slice(0, 3).map((r) => r.k.de).join(', ').padEnd(36)} | Farbe ${want.padEnd(10)} Modell ${colModelId.padEnd(10)} kombiniert ${colPixelId}`);
  }
  console.log(`\n== ${dtype} (${((Date.now() - t0) / 1000).toFixed(1)} s) Kategorie Top1 ${cat1}/${n}, Top2 ${cat2}/${n}; Farbe nur Modell ${colModel}/${n}, kombiniert ${colPixel}/${n}`);
  if (process.env.VERBOSE) console.log(rows.join('\n'));
}
