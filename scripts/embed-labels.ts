/**
 * Computes the text embeddings for every kind and colour once, so the app only needs the model's image half.
 * Run after changing src/recognize/labels.ts:  npm run embed-labels
 * Writes src/recognize/embeddings.json (normalised Float32 vectors, base64).
 */
import { AutoTokenizer, SiglipTextModel } from '@huggingface/transformers';
import { writeFileSync } from 'node:fs';
import { KINDS, COLOURS, kindPrompts, colourPrompts } from '../src/recognize/labels.ts';

export const MODEL = 'Marqo/marqo-fashionSigLIP';

const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const model = await SiglipTextModel.from_pretrained(MODEL, { dtype: 'fp32' });

const norm = (v: Float32Array) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};

async function embed(prompts: string[]): Promise<Float32Array> {
  const inputs = tokenizer(prompts, { padding: 'max_length', truncation: true });
  const { text_embeds } = await model(inputs);
  const [n, dim] = text_embeds.dims as [number, number];
  const data = text_embeds.data as Float32Array;
  const mean = new Float32Array(dim);
  for (let i = 0; i < n; i++) {
    const v = norm(data.slice(i * dim, (i + 1) * dim));
    for (let d = 0; d < dim; d++) mean[d] += v[d] / n;
  }
  return norm(mean);
}

const pack = async (list: { id: string }[], prompts: (x: any) => string[]) => {
  const vecs: Float32Array[] = [];
  for (const x of list) vecs.push(await embed(prompts(x)));
  const all = new Float32Array(vecs.length * vecs[0].length);
  vecs.forEach((v, i) => all.set(v, i * v.length));
  return { ids: list.map((x) => x.id), dim: vecs[0].length, data: Buffer.from(all.buffer).toString('base64') };
};

const out = { model: MODEL, kinds: await pack(KINDS, kindPrompts), colours: await pack(COLOURS, colourPrompts) };
writeFileSync(new URL('../src/recognize/embeddings.json', import.meta.url), JSON.stringify(out));
console.log(`${out.kinds.ids.length} Arten, ${out.colours.ids.length} Farben, ${out.kinds.dim} Dimensionen`);
