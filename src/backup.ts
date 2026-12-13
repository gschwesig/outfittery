import { zip, unzip, strToU8, strFromU8, type Zippable } from 'fflate';
import { db } from './db';

const TABLES = ['items', 'outfits', 'plans', 'trips', 'settings'] as const;

const ext = (type: string) => (type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg');

export async function exportBackup(): Promise<Blob> {
  const files: Zippable = {};
  const data: Record<string, unknown[]> = {};
  let n = 0;
  const walk = async (v: unknown): Promise<unknown> => {
    if (v instanceof Blob) {
      const path = `bilder/${++n}.${ext(v.type)}`;
      files[path] = [new Uint8Array(await v.arrayBuffer()), { level: 0 }];
      return { $blob: path, type: v.type };
    }
    if (Array.isArray(v)) return Promise.all(v.map(walk));
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) out[k] = await walk(x);
      return out;
    }
    return v;
  };
  for (const t of TABLES) data[t] = (await walk(await db.table(t).toArray())) as unknown[];
  files['daten.json'] = strToU8(JSON.stringify({ app: 'outfittery', version: 1, exportedAt: new Date().toISOString(), data }));
  const bytes = await new Promise<Uint8Array>((res, rej) => zip(files, (err, out) => (err ? rej(err) : res(out))));
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

export async function importBackup(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const files = await new Promise<Record<string, Uint8Array>>((res, rej) => unzip(bytes, (err, out) => (err ? rej(err) : res(out))));
  if (!files['daten.json']) throw new Error('Diese Datei ist kein Outfittery-Backup.');
  const parsed = JSON.parse(strFromU8(files['daten.json']));
  if (parsed.app !== 'outfittery') throw new Error('Diese Datei ist kein Outfittery-Backup.');
  const revive = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(revive);
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (typeof o.$blob === 'string') {
        const b = files[o.$blob];
        return new Blob(b ? [b as BlobPart] : [], { type: String(o.type ?? '') });
      }
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(o)) out[k] = revive(x);
      return out;
    }
    return v;
  };
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      const rows = (parsed.data[t] ?? []).map(revive);
      if (rows.length) await db.table(t).bulkPut(rows);
    }
  });
  return { items: parsed.data.items?.length ?? 0, outfits: parsed.data.outfits?.length ?? 0 };
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
