import Dexie, { type Table } from 'dexie';

export const CATEGORIES = [
  { id: 'oberteile', label: 'Oberteile' },
  { id: 'hosen', label: 'Hosen & Röcke' },
  { id: 'kleider', label: 'Kleider' },
  { id: 'jacken', label: 'Jacken' },
  { id: 'schuhe', label: 'Schuhe' },
  { id: 'taschen', label: 'Taschen' },
  { id: 'accessoires', label: 'Accessoires' },
  { id: 'schmuck', label: 'Schmuck' },
] as const;

export type Category = (typeof CATEGORIES)[number]['id'];

export const categoryLabel = (c: string) => CATEGORIES.find((x) => x.id === c)?.label ?? c;

export interface Item {
  id?: number;
  uid?: string; // stable across devices and backups
  image: Blob;
  original?: Blob;
  /** Where `image` was cut from `original`, in the original's pixels: [x, y, width, height]. Lets the cut-out be touched up later. */
  box?: [number, number, number, number];
  category: Category;
  name: string;
  color: string;
  brand: string;
  price?: number;
  purchaseDate?: string;
  tags: string[];
  createdAt: number;
  /** On the wish list: not bought yet. Left out of the closet, statistics and packing. */
  wish?: boolean;
  /** Product page in a shop, mostly for wish-list items. */
  link?: string;
}

/** Items the user owns (not on the wish list). */
export const owned = (items: Item[]) => items.filter((i) => !i.wish);

export interface CanvasNode {
  itemId: number;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

export interface OutfitCanvas {
  bg: string;
  width: number;
  height: number;
  nodes: CanvasNode[]; // in z-order, back to front
}

export interface Outfit {
  id?: number;
  uid?: string;
  type: 'collage' | 'photo';
  name: string;
  tags: string[];
  thumbnail: Blob;
  photo?: Blob;
  canvas?: OutfitCanvas;
  itemIds: number[];
  createdAt: number;
  updatedAt: number;
}

export interface Plan {
  date: string; // YYYY-MM-DD
  outfitId: number;
  worn: boolean;
}

export interface TripDay {
  date: string;
  outfitId?: number;
}

export interface Trip {
  id?: number;
  uid?: string;
  name: string;
  start: string;
  end: string;
  location: string;
  note: string;
  days: TripDay[];
  packed: number[];
}

export interface Setting {
  key: string;
  value: unknown;
}

class OutfitteryDB extends Dexie {
  items!: Table<Item, number>;
  outfits!: Table<Outfit, number>;
  plans!: Table<Plan, string>;
  trips!: Table<Trip, number>;
  settings!: Table<Setting, string>;

  constructor() {
    super('outfittery');
    this.version(1).stores({
      items: '++id, category, createdAt',
      outfits: '++id, type, createdAt, *itemIds',
      plans: 'date, outfitId',
      trips: '++id, start',
      settings: 'key',
    });
    this.version(2).stores({
      outfits: '++id, type, createdAt, updatedAt, *itemIds',
    });
    // v3: stable ids, so a backup can be merged without duplicates
    this.version(3)
      .stores({
        items: '++id, category, createdAt, uid',
        outfits: '++id, type, createdAt, updatedAt, *itemIds, uid',
        trips: '++id, start, uid',
      })
      .upgrade(async (tx) => {
        for (const t of ['items', 'outfits', 'trips'] as const) {
          await tx.table(t).toCollection().modify((r: any) => { if (!r.uid) r.uid = legacyUid(t, r); });
        }
      });
  }
}

/**
 * Stable id for records made before uids existed. Derived from the record itself,
 * so the same record in an old backup gets the same uid and is recognised when merging.
 */
export function legacyUid(table: 'items' | 'outfits' | 'trips', r: any): string {
  // createdAt can repeat within one multi-upload, so the record number is part of it
  if (table === 'trips') return `trip-${r.id}-${r.start}-${r.end}`;
  return `${table === 'items' ? 'item' : 'outfit'}-${r.id}-${r.createdAt}`;
}

const newUid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export const db = new OutfitteryDB();

for (const table of [db.items, db.outfits, db.trips] as Table<any, any>[]) {
  table.hook('creating', (_key, obj) => { if (!obj.uid) obj.uid = newUid(); });
}

// Remember when the user's data last changed, for the backup reminder.
export const KEY_CHANGE = 'outfittery.lastChange';
export const KEY_FIRST = 'outfittery.firstChange';
function markChanged() {
  const now = String(Date.now());
  localStorage.setItem(KEY_CHANGE, now);
  if (!localStorage.getItem(KEY_FIRST)) localStorage.setItem(KEY_FIRST, now);
}
for (const table of [db.items, db.outfits, db.plans, db.trips] as Table<any, any>[]) {
  table.hook('creating', markChanged);
  table.hook('updating', markChanged);
  table.hook('deleting', markChanged);
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await db.settings.get(key);
  return (s?.value as T) ?? fallback;
}

export async function setSetting(key: string, value: unknown) {
  await db.settings.put({ key, value });
}

/** How often each item was worn (plans marked worn), and when last. */
export async function wearStats() {
  const [plans, outfits] = await Promise.all([db.plans.toArray(), db.outfits.toArray()]);
  const byOutfit = new Map(outfits.map((o) => [o.id!, o]));
  const count = new Map<number, number>();
  const last = new Map<number, string>();
  const wornOutfits = new Set<number>();
  for (const p of plans) {
    if (!p.worn) continue;
    const o = byOutfit.get(p.outfitId);
    if (!o) continue;
    wornOutfits.add(o.id!);
    for (const id of new Set(o.itemIds)) {
      count.set(id, (count.get(id) ?? 0) + 1);
      if ((last.get(id) ?? '') < p.date) last.set(id, p.date);
    }
  }
  return { count, last, wornOutfits };
}

/** Delete an outfit and every reference to it. */
export async function deleteOutfit(id: number) {
  await db.transaction('rw', db.outfits, db.plans, db.trips, async () => {
    await db.outfits.delete(id);
    await db.plans.where('outfitId').equals(id).delete();
    await db.trips.toCollection().modify((t) => {
      t.days = t.days.map((d) => (d.outfitId === id ? { date: d.date } : d));
    });
  });
}

/** Delete an item, and remove it from outfits that use it. */
export async function deleteItem(id: number) {
  await db.transaction('rw', db.items, db.outfits, db.trips, async () => {
    await db.items.delete(id);
    await db.outfits.where('itemIds').equals(id).modify((o) => {
      o.itemIds = o.itemIds.filter((x) => x !== id);
      if (o.canvas) o.canvas.nodes = o.canvas.nodes.filter((n) => n.itemId !== id);
    });
    await db.trips.toCollection().modify((t) => {
      t.packed = t.packed.filter((x) => x !== id);
    });
  });
}
