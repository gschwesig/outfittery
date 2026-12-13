import { zip, unzip, strToU8, strFromU8, type Zippable } from 'fflate';
import { db, KEY_CHANGE, KEY_FIRST } from './db';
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

// ---------- Backup reminder bookkeeping (localStorage: lives and dies with the app's data) ----------
const KEY_BACKUP = 'outfittery.lastBackup';
const KEY_SNOOZE = 'outfittery.backupSnooze';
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
  const name = `outfittery-backup-${today()}.zip`;
  const canShareFiles = isTouch() && !!navigator.canShare?.({ files: [new File([''], 'x.zip', { type: 'application/zip' })] });
  let ready: File | null = null;
  const b = h('button', { class: 'btn btn-primary', onclick: async () => {
    if (ready) {
      try {
        await navigator.share({ files: [ready], title: 'Outfittery-Backup' });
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
