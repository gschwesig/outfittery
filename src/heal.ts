import { db } from './db';
import { blobUrl } from './ui';

/**
 * Safari can lose access to images stored in IndexedDB after the Mac sleeps: the pictures turn into "?" while
 * the text around them stays. Images from the database carry where they came from (`data-src="items:12:image"`),
 * so a broken one can be read again and shown, without reloading the page and losing what's being edited.
 */

type Table = 'items' | 'outfits';

/** The attribute value for an image read from `table` row `id`, field `field`. */
export const imgSrc = (table: Table, id: number | undefined, field: string) =>
  id === undefined ? undefined : `${table}:${id}:${field}`;

async function readBlob(src: string): Promise<Blob | undefined> {
  const [table, id, field] = src.split(':');
  const get = async () => ((await db.table(table).get(Number(id))) as Record<string, unknown> | undefined)?.[field];
  let v: unknown;
  try {
    v = await get();
  } catch (err) {
    // The connection to the database may be gone after sleep: open it again and retry once.
    console.warn('[bilder] Datenbank nicht erreichbar, öffne sie neu', err);
    db.close();
    await db.open();
    v = await get();
  }
  return v instanceof Blob ? v : undefined;
}

/** Read the image again and show it. `copy` keeps it in memory, no longer tied to the database file. */
async function reload(img: HTMLImageElement, copy: boolean) {
  const src = img.dataset.src;
  if (!src) return;
  try {
    const blob = await readBlob(src);
    if (!blob) return;
    img.src = copy ? URL.createObjectURL(new Blob([await blob.arrayBuffer()], { type: blob.type })) : blobUrl(blob);
  } catch (err) {
    console.warn('[bilder] Bild konnte nicht neu geladen werden', src, err);
  }
}

const HIDDEN_LONG = 5 * 60 * 1000;

export function installImageHealing() {
  // `error` doesn't bubble, so listen while it travels down (capture).
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.src) return;
      if (img.dataset.healed) return; // one try per image, so a really missing picture can't loop
      img.dataset.healed = '1';
      console.warn('[bilder] Bild kaputt, lade neu', img.dataset.src);
      reload(img, true);
    },
    true,
  );

  // Back after a long time away (e.g. the lid was closed): refresh every image from the database.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (!hiddenAt || Date.now() - hiddenAt < HIDDEN_LONG) return;
    hiddenAt = 0;
    for (const img of document.querySelectorAll<HTMLImageElement>('img[data-src]')) {
      delete img.dataset.healed;
      reload(img, false);
    }
  });
}
