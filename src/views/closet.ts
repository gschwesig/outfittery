import { db, CATEGORIES, categoryLabel, deleteItem, wearStats, type Item } from '../db';
import { h, fill, svg, icons, chips, emptyState, modal, toast, confirmDialog, blobUrl, parseTags, fmtDate, fmtMoney, today, safeLink, rotateButtons } from '../ui';
import { imgSrc } from '../heal';
import { sticker } from '../pickers';
import { cutout, autoCropBox, loadBitmap, rotateItem } from '../images';
import { editCutout } from '../cutout-editor';

export const wishlistView = (root: HTMLElement, p: Record<string, string>, query: URLSearchParams) =>
  closetView(root, p, query, true);

export async function closetView(root: HTMLElement, _p: Record<string, string>, query: URLSearchParams, wish = false) {
  let cat = query.get('kategorie') ?? 'alle';
  let q = '';
  const [all, stats] = await Promise.all([db.items.orderBy('createdAt').reverse().toArray(), wearStats()]);
  const items = all.filter((i) => !!i.wish === wish);
  const base = wish ? '#/wunschliste' : '#/schrank';

  const grid = h('div', { class: 'closet-grid' });
  const filters = h('div');
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.category, (counts.get(i.category) ?? 0) + 1);

  const draw = () => {
    fill(filters, 
      chips(
        [
          { id: 'alle', label: `Alle ${items.length}` },
          ...CATEGORIES.filter((c) => counts.get(c.id)).map((c) => ({ id: c.id, label: `${c.label} ${counts.get(c.id)}` })),
        ],
        cat,
        (c) => { cat = c; draw(); },
      ),
    );
    const needle = q.trim().toLowerCase();
    const list = items.filter(
      (i) =>
        (cat === 'alle' || i.category === cat) &&
        (!needle || [i.name, i.brand, i.color, ...i.tags].some((s) => s?.toLowerCase().includes(needle))),
    );
    if (!items.length) {
      fill(grid, 
        wish
          ? emptyState(
              'Deine Wunschliste ist noch leer',
              'Sammle hier Teile, die du dir kaufen möchtest: Produktbild im Shop kopieren, hier einfügen und den Link dazu. In Dress Me und im Outfit-Editor siehst du dann, womit du sie kombinieren kannst.',
              h('a', { class: 'btn btn-primary', href: `${base}/neu` }, 'Ersten Wunsch hinzufügen'),
            )
          : emptyState(
              'Dein Schrank ist noch leer',
              'Lade Fotos von Kleidung, Schuhen und Accessoires hoch. Der Hintergrund wird automatisch entfernt.',
              h('a', { class: 'btn btn-primary', href: `${base}/neu` }, 'Erste Teile hinzufügen'),
            ),
      );
      return;
    }
    fill(grid, 
      ...(list.length
        ? list.map((i) =>
            h(
              'button',
              { class: 'closet-card', onclick: () => openItem(i, stats.count.get(i.id!) ?? 0, stats.last.get(i.id!)) },
              h('div', { class: 'closet-card-img' }, sticker(i)),
              h('span', { class: 'closet-card-name' }, i.name || categoryLabel(i.category)),
            ),
          )
        : [emptyState('Nichts gefunden', 'Kein Teil passt zu Suche und Filter.')]),
    );
  };

  root.append(
    h(
      'header',
      { class: 'page-head' },
      h('h1', null, wish ? 'Wunschliste' : 'Schrank'),
      h(
        'div',
        { class: 'page-actions' },
        h(
          'label',
          { class: 'search' },
          svg(icons.search),
          h('input', {
            type: 'search',
            placeholder: 'Name, Marke, Farbe, Tag',
            'aria-label': wish ? 'Wunschliste durchsuchen' : 'Schrank durchsuchen',
            oninput: (e: Event) => { q = (e.target as HTMLInputElement).value; draw(); },
          }),
        ),
        h('a', { class: 'btn btn-primary', href: `${base}/neu` }, svg(icons.plus), wish ? 'Wunsch hinzufügen' : 'Teile hinzufügen'),
      ),
    ),
    filters,
    grid,
  );
  draw();
}

async function openItem(item: Item, worn: number, lastWorn?: string) {
  const outfitCount = await db.outfits.where('itemIds').equals(item.id!).count();
  const f = {
    name: h('input', { value: item.name, placeholder: 'z. B. Blaue Jeansjacke' }),
    category: h(
      'select',
      null,
      CATEGORIES.map((c) => h('option', { value: c.id, selected: c.id === item.category }, c.label)),
    ),
    color: h('input', { value: item.color, placeholder: 'z. B. Blau' }),
    brand: h('input', { value: item.brand, placeholder: 'z. B. Levi’s' }),
    price: h('input', { type: 'number', min: '0', step: '0.01', value: item.price ?? '', placeholder: '0' }),
    purchaseDate: h('input', { type: 'date', value: item.purchaseDate ?? '' }),
    tags: h('input', { value: item.tags.join(', '), placeholder: 'sommer, büro' }),
    link: h('input', { type: 'url', value: item.link ?? '', placeholder: 'https://…' }),
  };
  let useOriginal = false;
  const img = h('img', { class: 'sticker sticker-lg', src: blobUrl(item.image), 'data-src': imgSrc('items', item.id, 'image'), alt: item.name });
  let changed = false;
  const touchUp: HTMLButtonElement = h('button', {
    class: 'btn btn-quiet btn-sm', 'data-tour': 'touch-up-item',
    onclick: async () => {
      touchUp.disabled = true;
      try {
        let start = item.box ? { image: item.image, box: item.box } : null;
        if (!start) {
          // Added before touching up existed: cut it out again, so the cut-out lines up with the original.
          start = await autoCropBox(await cutout(item.original!, (label, frac) => {
            touchUp.textContent = `${label} ${Math.round(frac * 100)} %`;
          }));
        }
        touchUp.replaceChildren(svg(icons.edit), 'Nachbessern');
        const r = await editCutout(item.original!, start.image, start.box);
        if (!r) return;
        await saveCutout(item, r.image, r.box);
        Object.assign(item, r);
        img.src = blobUrl(r.image);
        img.classList.add('sticker');
        useOriginal = false;
        changed = true;
        toast('Freistellung gespeichert');
      } catch (err) {
        console.error(err);
        toast('Das Freistellen hat nicht geklappt.', 'error');
      } finally {
        touchUp.disabled = false;
        touchUp.replaceChildren(svg(icons.edit), 'Nachbessern');
      }
    },
  }, svg(icons.edit), 'Nachbessern');

  const save = async (extra: Partial<Item> = {}) => {
    const price = parseFloat(f.price.value);
    await db.items.update(item.id!, {
      name: f.name.value.trim(),
      category: f.category.value as Item['category'],
      color: f.color.value.trim(),
      brand: f.brand.value.trim(),
      price: Number.isFinite(price) ? price : undefined,
      purchaseDate: f.purchaseDate.value || undefined,
      tags: parseTags(f.tags.value),
      link: safeLink(f.link.value),
      ...extra,
    });
    close();
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };

  const close = modal(
    h(
      'div',
      { class: 'item-detail' },
      h(
        'div',
        { class: 'item-detail-img' },
        img,
        item.original
          ? h(
              'button',
              {
                class: 'btn btn-quiet btn-sm',
                onclick: (e: Event) => {
                  useOriginal = !useOriginal;
                  img.src = blobUrl(useOriginal ? item.original! : item.image);
                  img.dataset.src = imgSrc('items', item.id, useOriginal ? 'original' : 'image');
                  delete img.dataset.healed;
                  img.classList.toggle('sticker', !useOriginal);
                  (e.target as HTMLElement).textContent = useOriginal ? 'Freigestellt zeigen' : 'Original zeigen';
                },
              },
              'Original zeigen',
            )
          : null,
        h('div', { class: 'img-tools' },
          item.original ? touchUp : null,
          rotateButtons(async (turns) => {
            const r = await rotateItem(item, turns);
            await saveRotation(item, r);
            Object.assign(item, r);
            img.src = blobUrl(useOriginal ? item.original! : item.image);
            delete img.dataset.healed;
            changed = true;
          }),
        ),
      ),
      h(
        'div',
        { class: 'item-detail-form' },
        h('h2', null, item.name || categoryLabel(item.category)),
        item.wish
          ? h('p', { class: 'muted' },
              `Auf der Wunschliste, in ${outfitCount} ${outfitCount === 1 ? 'Outfit' : 'Outfits'} eingeplant.`,
              safeLink(item.link) ? [' ', h('a', { href: safeLink(item.link), target: '_blank', rel: 'noopener noreferrer' }, 'Zum Shop')] : null)
          : h(
          'p',
          { class: 'muted' },
          `In ${outfitCount} ${outfitCount === 1 ? 'Outfit' : 'Outfits'}, ${worn}-mal getragen` +
            (lastWorn ? `, zuletzt am ${fmtDate(lastWorn, { day: 'numeric', month: 'long' })}` : '') +
            (item.price && worn ? `. ${fmtMoney(item.price / worn)} pro Tragen.` : '.'),
        ),
        h('div', { class: 'form-grid' },
          field('Name', f.name), field('Kategorie', f.category),
          field('Farbe', f.color), field('Marke', f.brand),
          field('Preis (€)', f.price), item.wish ? null : field('Gekauft am', f.purchaseDate),
          field('Tags, mit Komma getrennt', f.tags, true),
          item.wish || item.link ? field('Link zum Shop', f.link, true) : null,
        ),
        h(
          'div',
          { class: 'row-between' },
          h(
            'button',
            {
              class: 'btn btn-danger-quiet',
              onclick: async () => {
                const ok = await confirmDialog(
                  'Teil löschen?',
                  `„${item.name || categoryLabel(item.category)}“ wird ${item.wish ? 'von der Wunschliste' : 'aus dem Schrank'} und aus allen Outfits entfernt.`,
                  'Löschen',
                );
                if (!ok) return;
                await deleteItem(item.id!);
                close();
                toast('Teil gelöscht');
                window.dispatchEvent(new HashChangeEvent('hashchange'));
              },
            },
            svg(icons.trash), 'Löschen',
          ),
          h('div', { class: 'row-end' },
            item.wish
              ? h('button', {
                  class: 'btn', 'data-tour': 'bought',
                  onclick: async () => {
                    // Dexie removes a property that is updated to undefined
                    await save({ wish: undefined, purchaseDate: f.purchaseDate.value || today() });
                    toast('Jetzt in deinem Schrank');
                  },
                }, svg(icons.bag), 'Gekauft')
              : null,
            h('button', { class: 'btn btn-primary', onclick: async () => { await save(); toast('Änderungen gespeichert'); } }, 'Änderungen speichern'),
          ),
        ),
      ),
    ),
    { wide: true, onClose: () => { if (changed) window.dispatchEvent(new HashChangeEvent('hashchange')); } },
  );
}

/** Save a touched-up cut-out. Collages keep the item's height; its width follows the new shape. */
async function saveCutout(item: Item, image: Blob, box: [number, number, number, number]) {
  const bmp = await loadBitmap(image);
  const aspect = ('naturalWidth' in bmp ? bmp.naturalWidth / bmp.naturalHeight : bmp.width / bmp.height) || 1;
  await db.transaction('rw', [db.items, db.outfits], async () => {
    await db.items.update(item.id!, { image, box });
    const outfits = await db.outfits.where('itemIds').equals(item.id!).toArray();
    for (const o of outfits) {
      if (!o.canvas) continue;
      const nodes = o.canvas.nodes.map((n) => (n.itemId === item.id ? { ...n, width: n.height * aspect } : n));
      await db.outfits.update(o.id!, { canvas: { ...o.canvas, nodes } });
    }
  });
}

/** Save a turned item. Collages keep the piece's size and place; only its width and height swap. */
async function saveRotation(item: Item, r: Pick<Item, 'image' | 'original' | 'box'>) {
  await db.transaction('rw', [db.items, db.outfits], async () => {
    await db.items.update(item.id!, r);
    const outfits = await db.outfits.where('itemIds').equals(item.id!).toArray();
    for (const o of outfits) {
      if (!o.canvas) continue;
      const nodes = o.canvas.nodes.map((n) => (n.itemId === item.id ? { ...n, width: n.height, height: n.width } : n));
      await db.outfits.update(o.id!, { canvas: { ...o.canvas, nodes } });
    }
  });
}

export function field(label: string, input: HTMLElement, wide = false) {
  return h('label', { class: `field${wide ? ' field-wide' : ''}` }, h('span', null, label), input);
}
