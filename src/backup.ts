import { zip, unzip, strToU8, strFromU8, type Zippable } from 'fflate';
import { db, KEY_CHANGE, KEY_FIRST, legacyUid, type Item, type Outfit, type Plan, type Trip, type Setting } from './db';
import { h, toast, today, isTouch } from './ui';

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
  files['daten.json'] = strToU8(JSON.stringify({ app: 'schraenk', version: 1, exportedAt: new Date().toISOString(), data }));
  const bytes = await new Promise<Uint8Array>((res, rej) => zip(files, (err, out) => (err ? rej(err) : res(out))));
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

export interface BackupData {
  exportedAt?: string;
  items: Item[];
  outfits: Outfit[];
  plans: Plan[];
  trips: Trip[];
  settings: Setting[];
}

/** Unpack and check a backup file. Records get their stable uid (older backups had none). */
export async function readBackup(file: Blob): Promise<BackupData> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let files: Record<string, Uint8Array>;
  try {
    files = await new Promise((res, rej) => unzip(bytes, (err, out) => (err ? rej(err) : res(out))));
  } catch {
    throw new Error('Diese Datei ist kein schraenk-Backup. Wähle die ZIP-Datei, nicht den entpackten Ordner.');
  }
  if (!files['daten.json']) throw new Error('Diese Datei ist kein schraenk-Backup.');
  const parsed = JSON.parse(strFromU8(files['daten.json']));
  // Backups from before the rename still say 'outfittery'.
  if (parsed.app !== 'schraenk' && parsed.app !== 'outfittery') throw new Error('Diese Datei ist kein schraenk-Backup.');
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
  const rows = <T,>(t: string) => ((parsed.data?.[t] ?? []) as unknown[]).map(revive) as T[];
  const data: BackupData = {
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
    items: rows<Item>('items'),
    outfits: rows<Outfit>('outfits'),
    plans: rows<Plan>('plans'),
    trips: rows<Trip>('trips'),
    settings: rows<Setting>('settings'),
  };
  for (const t of ['items', 'outfits', 'trips'] as const) {
    for (const r of data[t] as { uid?: string }[]) if (!r.uid) r.uid = legacyUid(t, r);
  }
  return data;
}

/** Replace everything in the app with the backup. */
export async function replaceWithBackup(data: BackupData) {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      if (data[t].length) await db.table(t).bulkPut(data[t]);
    }
  });
  return { items: data.items.length, outfits: data.outfits.length };
}

/**
 * Add what is missing from the backup; keep everything that is already here unchanged.
 * Records are matched by uid; a planned day already taken here keeps its outfit.
 */
export async function mergeBackup(data: BackupData) {
  const added = { items: 0, outfits: 0, plans: 0, trips: 0 };
  await db.transaction('rw', [db.items, db.outfits, db.plans, db.trips], async () => {
    // Items: backup id -> id here
    const itemId = new Map<number, number>();
    for (const it of data.items) {
      const existing = await db.items.where('uid').equals(it.uid!).first();
      if (existing) { itemId.set(it.id!, existing.id!); continue; }
      const { id: oldId, ...rest } = it;
      itemId.set(oldId!, await db.items.add(rest));
      added.items++;
    }
    const mapItems = (ids: number[]) => ids.map((i) => itemId.get(i)).filter((x): x is number => x !== undefined);

    // Outfits, with their pieces pointing to the ids here
    const outfitId = new Map<number, number>();
    for (const o of data.outfits) {
      const existing = await db.outfits.where('uid').equals(o.uid!).first();
      if (existing) { outfitId.set(o.id!, existing.id!); continue; }
      const { id: oldId, ...rest } = o;
      const canvas = rest.canvas && {
        ...rest.canvas,
        nodes: rest.canvas.nodes
          .filter((n) => itemId.has(n.itemId))
          .map((n) => ({ ...n, itemId: itemId.get(n.itemId)! })),
      };
      outfitId.set(oldId!, await db.outfits.add({ ...rest, canvas, itemIds: mapItems(rest.itemIds) }));
      added.outfits++;
    }

    // Planned days: only days that are still free here
    for (const p of data.plans) {
      const oid = outfitId.get(p.outfitId);
      if (oid === undefined || (await db.plans.get(p.date))) continue;
      await db.plans.add({ ...p, outfitId: oid });
      added.plans++;
    }

    // Trips
    for (const t of data.trips) {
      if (await db.trips.where('uid').equals(t.uid!).first()) continue;
      const { id: _old, ...rest } = t;
      await db.trips.add({
        ...rest,
        days: rest.days.map((d) => (d.outfitId !== undefined && outfitId.has(d.outfitId) ? { date: d.date, outfitId: outfitId.get(d.outfitId) } : { date: d.date })),
        packed: mapItems(rest.packed),
      });
      added.trips++;
    }
  });
  return added;
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- Backup reminder bookkeeping (localStorage: lives and dies with the app's data) ----------
const KEY_BACKUP = 'schraenk.lastBackup';
const KEY_SNOOZE = 'schraenk.backupSnooze';
const DAY = 86_400_000;

const num = (k: string) => { const v = Number(localStorage.getItem(k)); return v > 0 ? v : null; };
export const lastBackupAt = () => num(KEY_BACKUP);
export function markBackedUp() { localStorage.setItem(KEY_BACKUP, String(Date.now())); localStorage.removeItem(KEY_SNOOZE); }
export function snoozeBackup(days = 3) { localStorage.setItem(KEY_SNOOZE, String(Date.now() + days * DAY)); }


/**
 * Should we remind? Only if something changed since the last backup, and
 * the last backup is 14+ days old (or, without any backup, the first data is 7+ days old).
 */
export function backupDue(): { due: false } | { due: true; days: number | null } {
  const now = Date.now();
  const snooze = num(KEY_SNOOZE);
  if (snooze && snooze > now) return { due: false };
  const changed = num(KEY_CHANGE);
  const backup = lastBackupAt();
  if (!changed || (backup && changed <= backup)) return { due: false };
  if (backup) {
    const days = Math.floor((now - backup) / DAY);
    return days >= 14 ? { due: true, days } : { due: false };
  }
  const first = num(KEY_FIRST) ?? changed;
  return now - first >= 7 * DAY ? { due: true, days: null } : { due: false };
}

/** Mac: one click downloads. iPhone: build first, then share to Files (Safari only allows sharing right after a tap). */
export function backupButton(onDone?: () => void) {
  const name = `schraenk-backup-${today()}.zip`;
  const canShareFiles = isTouch() && !!navigator.canShare?.({ files: [new File([''], 'x.zip', { type: 'application/zip' })] });
  let ready: File | null = null;
  const b = h('button', { class: 'btn btn-primary', onclick: async () => {
    if (ready) {
      try {
        await navigator.share({ files: [ready], title: 'schraenk-Backup' });
        markBackedUp();
        toast('Backup gesichert');
        onDone?.();
      } catch (err) {
        if ((err as Error).name !== 'AbortError') toast('Teilen hat nicht geklappt. Versuch es noch einmal.', 'error');
      }
      return;
    }
    b.disabled = true;
    b.textContent = 'Backup wird erstellt';
    try {
      const blob = await exportBackup();
      if (canShareFiles) {
        ready = new File([blob], name, { type: 'application/zip' });
        b.textContent = 'In Dateien sichern';
      } else {
        download(blob, name);
        markBackedUp();
        toast('Backup heruntergeladen');
        onDone?.();
        b.textContent = 'Backup herunterladen';
      }
    } catch {
      toast('Das Backup konnte nicht erstellt werden.', 'error');
      b.textContent = canShareFiles ? 'Backup erstellen' : 'Backup herunterladen';
    } finally {
      b.disabled = false;
    }
  } }, canShareFiles ? 'Backup erstellen' : 'Backup herunterladen');
  return b;
}
