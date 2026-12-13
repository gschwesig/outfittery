import { db, CATEGORIES, categoryLabel, deleteItem, wearStats, type Item } from '../db';
import { h, fill, svg, icons, chips, emptyState, modal, toast, confirmDialog, blobUrl, parseTags, fmtDate, fmtMoney } from '../ui';
import { sticker } from '../pickers';

export async function closetView(root: HTMLElement, _p: Record<string, string>, query: URLSearchParams) {
  let cat = query.get('kategorie') ?? 'alle';
  let q = '';
  const [items, stats] = await Promise.all([db.items.orderBy('createdAt').reverse().toArray(), wearStats()]);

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
        emptyState(
          'Dein Schrank ist noch leer',
          'Lade Fotos von Kleidung, Schuhen und Accessoires hoch. Der Hintergrund wird automatisch entfernt.',
          h('a', { class: 'btn btn-primary', href: '#/schrank/neu' }, 'Erste Teile hinzufügen'),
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
      h('h1', null, 'Schrank'),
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
            'aria-label': 'Schrank durchsuchen',
            oninput: (e: Event) => { q = (e.target as HTMLInputElement).value; draw(); },
          }),
        ),
        h('a', { class: 'btn btn-primary', href: '#/schrank/neu' }, svg(icons.plus), 'Teile hinzufügen'),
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
  };
  let useOriginal = false;
  const img = h('img', { class: 'sticker sticker-lg', src: blobUrl(item.image), alt: item.name });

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
                  img.classList.toggle('sticker', !useOriginal);
                  (e.target as HTMLElement).textContent = useOriginal ? 'Freigestellt zeigen' : 'Original zeigen';
                },
              },
              'Original zeigen',
            )
          : null,
      ),
      h(
        'div',
        { class: 'item-detail-form' },
        h('h2', null, item.name || categoryLabel(item.category)),
        h(
          'p',
          { class: 'muted' },
          `In ${outfitCount} ${outfitCount === 1 ? 'Outfit' : 'Outfits'}, ${worn}-mal getragen` +
            (lastWorn ? `, zuletzt am ${fmtDate(lastWorn, { day: 'numeric', month: 'long' })}` : '') +
            (item.price && worn ? `. ${fmtMoney(item.price / worn)} pro Tragen.` : '.'),
        ),
        h('div', { class: 'form-grid' },
          field('Name', f.name), field('Kategorie', f.category),
          field('Farbe', f.color), field('Marke', f.brand),
          field('Preis (€)', f.price), field('Gekauft am', f.purchaseDate),
          field('Tags, mit Komma getrennt', f.tags, true),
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
                  `„${item.name || categoryLabel(item.category)}“ wird aus dem Schrank und aus allen Outfits entfernt.`,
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
          h(
            'button',
            {
              class: 'btn btn-primary',
              onclick: async () => {
                const price = parseFloat(f.price.value);
                await db.items.update(item.id!, {
                  name: f.name.value.trim(),
                  category: f.category.value as Item['category'],
                  color: f.color.value.trim(),
                  brand: f.brand.value.trim(),
                  price: Number.isFinite(price) ? price : undefined,
                  purchaseDate: f.purchaseDate.value || undefined,
                  tags: parseTags(f.tags.value),
                });
                close();
                toast('Änderungen gespeichert');
                window.dispatchEvent(new HashChangeEvent('hashchange'));
              },
            },
            'Änderungen speichern',
          ),
        ),
      ),
    ),
    { wide: true },
  );
}

export function field(label: string, input: HTMLElement, wide = false) {
  return h('label', { class: `field${wide ? ' field-wide' : ''}` }, h('span', null, label), input);
}
