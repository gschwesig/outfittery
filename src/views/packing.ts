import { db, categoryLabel, CATEGORIES } from '../db';
import { h, fill, svg, icons, chips, emptyState } from '../ui';
import { sticker, wishBadge } from '../pickers';

export async function packingView(root: HTMLElement, params: Record<string, string>) {
  const id = Number(params.id);
  const trip = await db.trips.get(id);
  if (!trip) { location.hash = '#/reisen'; return; }
  const outfits = (await db.outfits.bulkGet(trip.days.map((d) => d.outfitId ?? -1))).filter(Boolean);
  const uses = new Map<number, number>();
  for (const o of outfits) for (const i of new Set(o!.itemIds)) uses.set(i, (uses.get(i) ?? 0) + 1);
  const order = new Map(CATEGORIES.map((c, i) => [c.id as string, i]));
  const items = (await db.items.bulkGet([...uses.keys()])).filter(Boolean).map((i) => i!)
    .sort((a, b) => (order.get(a.category)! - order.get(b.category)!) || a.name.localeCompare(b.name));
  const packed = new Set(trip.packed.filter((x) => uses.has(x)));

  let tab: 'offen' | 'gepackt' = 'offen';
  let q = '';
  const progress = h('div', { class: 'progress' });
  const tabs = h('div');
  const list = h('div', { class: 'pack-list' });

  const draw = () => {
    const done = packed.size;
    const total = items.length;
    fill(progress, 
      h('div', { class: 'progress-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(done) },
        h('div', { class: 'progress-fill', style: { width: total ? `${(done / total) * 100}%` : '0' } })),
      h('p', null, h('strong', null, `${done} von ${total}`), ' Teilen gepackt'),
    );
    fill(tabs, 
      chips([{ id: 'offen', label: `Noch einpacken ${total - done}` }, { id: 'gepackt', label: `Gepackt ${done}` }], tab, (t) => { tab = t; draw(); }),
    );
    const needle = q.trim().toLowerCase();
    const shown = items.filter((i) => (tab === 'gepackt') === packed.has(i.id!) &&
      (!needle || [i.name, i.brand, i.color, categoryLabel(i.category)].some((s) => s.toLowerCase().includes(needle))));
    fill(list, 
      ...(shown.length
        ? shown.map((i) =>
            h('label', { class: 'pack-row' },
              h('input', { type: 'checkbox', checked: packed.has(i.id!), onchange: async () => {
                packed.has(i.id!) ? packed.delete(i.id!) : packed.add(i.id!);
                await db.trips.update(id, { packed: [...packed] });
                draw();
              } }),
              h('div', { class: 'pack-img' }, sticker(i)),
              h('div', null,
                h('strong', null, i.name || categoryLabel(i.category), ' ', wishBadge(i, 'noch kaufen')),
                h('span', { class: 'muted' }, `${categoryLabel(i.category)}, in ${uses.get(i.id!)} ${uses.get(i.id!) === 1 ? 'Outfit' : 'Outfits'}`)),
            ))
        : [items.length
            ? emptyState(tab === 'offen' ? 'Alles eingepackt' : 'Noch nichts gepackt', tab === 'offen' ? 'Gute Reise!' : 'Hake Teile ab, sobald sie im Koffer sind.')
            : emptyState('Die Packliste ist leer', 'Wähle zuerst für die Reisetage Outfits aus.', h('a', { class: 'btn btn-primary', href: `#/reise/${id}` }, 'Outfits planen'))]),
    );
  };

  root.append(
    h('header', { class: 'page-head' },
      h('div', null, h('a', { class: 'back', href: `#/reise/${id}` }, svg(icons.left), trip.name), h('h1', null, 'Packliste')),
      h('div', { class: 'page-actions' },
        h('label', { class: 'search' }, svg(icons.search),
          h('input', { type: 'search', placeholder: 'Suchen', 'aria-label': 'Packliste durchsuchen', oninput: (e: Event) => { q = (e.target as HTMLInputElement).value; draw(); } }))),
    ),
    progress, tabs, list,
  );
  draw();
}
