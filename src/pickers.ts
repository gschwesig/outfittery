import { db, CATEGORIES, owned, type Item, type Outfit } from './db';
import { h, fill, blobUrl, modal, chips, emptyState } from './ui';
import { imgSrc } from './heal';

export function sticker(item: Item, cls = '') {
  return h('img', { class: `sticker ${cls}`, src: blobUrl(item.image), 'data-src': imgSrc('items', item.id, 'image'), alt: item.name || 'Teil', draggable: 'false' });
}

/** A small label on wish-list items, wherever they show up next to owned ones. */
export function wishBadge(item: Item, text = 'Wunsch') {
  return item.wish ? h('span', { class: 'wish-badge' }, text) : null;
}

export function outfitThumb(o: Outfit) {
  return h('img', {
    class: `outfit-thumb ${o.type === 'photo' ? 'is-photo' : ''}`,
    src: blobUrl(o.thumbnail),
    'data-src': imgSrc('outfits', o.id, 'thumbnail'),
    alt: o.name || 'Outfit',
    draggable: 'false',
  });
}

/** Pick several items from the closet. Resolves with the chosen ids (or null if closed). */
export async function pickItems(preselected: number[] = [], title = 'Teile auswählen'): Promise<number[] | null> {
  const items = owned(await db.items.orderBy('createdAt').reverse().toArray());
  const chosen = new Set(preselected);
  let cat: string = 'alle';
  let done = false;
  return new Promise((resolve) => {
    const grid = h('div', { class: 'pick-grid' });
    const filter = h('div');
    const count = h('span', { class: 'muted' });
    const draw = () => {
      fill(filter, 
        chips([{ id: 'alle', label: 'Alle' }, ...CATEGORIES], cat, (c) => { cat = c; draw(); }),
      );
      const list = items.filter((i) => cat === 'alle' || i.category === cat);
      fill(grid, 
        ...(list.length
          ? list.map((i) =>
              h(
                'button',
                {
                  class: `pick${chosen.has(i.id!) ? ' on' : ''}`,
                  'aria-pressed': String(chosen.has(i.id!)),
                  onclick: () => {
                    chosen.has(i.id!) ? chosen.delete(i.id!) : chosen.add(i.id!);
                    draw();
                  },
                },
                sticker(i),
              ),
            )
          : [emptyState('Hier ist noch nichts', 'In dieser Kategorie gibt es noch keine Teile.')]),
      );
      count.textContent = `${chosen.size} ausgewählt`;
    };
    draw();
    const close = modal(
      h(
        'div',
        { class: 'picker' },
        h('h2', null, title),
        filter,
        grid,
        h(
          'div',
          { class: 'row-end' },
          count,
          h('button', { class: 'btn btn-primary', onclick: () => { done = true; close(); } }, 'Übernehmen'),
        ),
      ),
      { wide: true, onClose: () => resolve(done ? [...chosen] : null) },
    );
  });
}

/** Pick one outfit. Resolves with its id (or null). */
export async function pickOutfit(title = 'Outfit wählen'): Promise<number | null> {
  const outfits = await db.outfits.orderBy('updatedAt').reverse().toArray();
  let picked: number | null = null;
  return new Promise((resolve) => {
    const close = modal(
      h(
        'div',
        { class: 'picker' },
        h('h2', null, title),
        outfits.length
          ? h(
              'div',
              { class: 'pick-grid pick-grid-outfits' },
              outfits.map((o) =>
                h(
                  'button',
                  { class: 'pick pick-outfit', onclick: () => { picked = o.id!; close(); } },
                  outfitThumb(o),
                  h('span', { class: 'pick-label' }, o.name || 'Ohne Namen'),
                ),
              ),
            )
          : emptyState('Noch keine Outfits', 'Leg zuerst unter „Outfits“ eine Collage oder ein Foto-Outfit an.'),
      ),
      { wide: true, onClose: () => resolve(picked) },
    );
  });
}
