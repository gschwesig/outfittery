import { db, type Category, type Item } from '../db';
import { h, fill, svg, icons, chips, emptyState } from '../ui';
import { sticker, wishBadge } from '../pickers';

interface RowDef { id: string; label: string; cats: Category[] }

const ROWS: Record<string, RowDef> = {
  jacke: { id: 'jacke', label: 'Jacke', cats: ['jacken'] },
  oben: { id: 'oben', label: 'Oben', cats: ['oberteile', 'kleider'] },
  unten: { id: 'unten', label: 'Unten', cats: ['hosen'] },
  schuhe: { id: 'schuhe', label: 'Schuhe', cats: ['schuhe'] },
  extra: { id: 'extra', label: 'Tasche & Accessoires', cats: ['taschen', 'accessoires', 'schmuck'] },
};

const PRESETS: Record<string, string[]> = {
  '2': ['oben', 'schuhe'],
  '3': ['oben', 'unten', 'schuhe'],
  '4': ['jacke', 'oben', 'unten', 'schuhe'],
};

interface RowState { def: RowDef; items: Item[]; index: number; pinned: boolean }

export async function dressMeView(root: HTMLElement) {
  const all = await db.items.toArray();
  const hasWishes = all.some((i) => i.wish);
  let withWishes = hasWishes && sessionStorage.getItem('dressme-wishes') === '1';
  let preset = sessionStorage.getItem('dressme-preset') ?? '3';
  let withExtra = sessionStorage.getItem('dressme-extra') === '1';
  let color = '';
  let tag = '';
  const colors = [...new Set(all.map((i) => i.color.trim().toLowerCase()).filter(Boolean))].sort();
  const tags = [...new Set(all.flatMap((i) => i.tags))].sort();
  let rows: RowState[] = [];

  const rowsBox = h('div', { class: 'dm-rows' });
  const controls = h('div', { class: 'dm-controls' });

  const pool = (def: RowDef) =>
    all.filter((i) => (withWishes || !i.wish) && def.cats.includes(i.category) && (!color || i.color.trim().toLowerCase() === color) && (!tag || i.tags.includes(tag)));

  function build() {
    const ids = [...PRESETS[preset], ...(withExtra ? ['extra'] : [])];
    const old = new Map(rows.map((r) => [r.def.id, r]));
    rows = ids.map((id) => {
      const def = ROWS[id];
      const items = pool(def);
      const prev = old.get(id);
      const keep = prev?.pinned ? items.findIndex((i) => i.id === prev.items[prev.index]?.id) : -1;
      return { def, items, index: keep >= 0 ? keep : Math.floor(Math.random() * Math.max(1, items.length)), pinned: keep >= 0 };
    });
    draw();
  }

  function shuffle() {
    for (const r of rows) if (!r.pinned && r.items.length > 1) {
      let n = r.index;
      while (n === r.index) n = Math.floor(Math.random() * r.items.length);
      r.index = n;
    }
    draw();
  }

  function draw() {
    rowsBox.style.setProperty('--rows', String(rows.length || 3));
    fill(controls, 
      h('div', { class: 'dm-control' }, h('span', { class: 'muted' }, 'Reihen'),
        chips([{ id: '2', label: '2' }, { id: '3', label: '3' }, { id: '4', label: '4' }], preset, (p) => { preset = p; sessionStorage.setItem('dressme-preset', p); build(); })),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: withExtra, onchange: (e: Event) => { withExtra = (e.target as HTMLInputElement).checked; sessionStorage.setItem('dressme-extra', withExtra ? '1' : '0'); build(); } }), 'Tasche & Accessoires'),
      hasWishes ? h('label', { class: 'check', 'data-tour': 'dm-wishes' }, h('input', { type: 'checkbox', checked: withWishes, onchange: (e: Event) => { withWishes = (e.target as HTMLInputElement).checked; sessionStorage.setItem('dressme-wishes', withWishes ? '1' : '0'); build(); } }), 'Wunschliste') : null,
      colors.length ? h('label', { class: 'select-inline' }, 'Farbe',
        h('select', { onchange: (e: Event) => { color = (e.target as HTMLSelectElement).value; build(); } },
          h('option', { value: '' }, 'alle'), colors.map((c) => h('option', { value: c, selected: c === color }, c)))) : null,
      tags.length ? h('label', { class: 'select-inline' }, 'Tag',
        h('select', { onchange: (e: Event) => { tag = (e.target as HTMLSelectElement).value; build(); } },
          h('option', { value: '' }, 'alle'), tags.map((t) => h('option', { value: t, selected: t === tag }, t)))) : null,
    );

    fill(rowsBox, 
      ...rows.map((r) => {
        const n = r.items.length;
        const at = (k: number) => r.items[((r.index + k) % n + n) % n];
        const step = (d: number) => { if (!r.pinned && n) { r.index = ((r.index + d) % n + n) % n; draw(); } };
        if (!n) {
          return h('section', { class: 'dm-row dm-row-empty' },
            h('span', { class: 'dm-label' }, r.def.label),
            h('p', { class: 'muted' }, color || tag ? 'Kein Teil passt zum Filter.' : 'Noch keine Teile in dieser Kategorie.'));
        }
        return h('section', { class: `dm-row${r.pinned ? ' pinned' : ''}`, 'aria-label': r.def.label },
          h('span', { class: 'dm-label' }, r.def.label),
          h('button', { class: 'dm-arrow', 'aria-label': 'Vorheriges', disabled: r.pinned || n < 2, onclick: () => step(-1) }, svg(icons.left)),
          h('div', { class: 'dm-track', onpointerdown: (e: PointerEvent) => swipeStart(e), onpointerup: (e: PointerEvent) => swipeEnd(e, step) },
            n > 2 ? h('button', { class: 'dm-side', tabindex: '-1', onclick: () => Date.now() - lastSwipe > 300 && step(-1) }, sticker(at(-1))) : h('span', { class: 'dm-side' }),
            h('div', { class: 'dm-main' }, sticker(at(0)), wishBadge(at(0))),
            n > 1 ? h('button', { class: 'dm-side', tabindex: '-1', onclick: () => Date.now() - lastSwipe > 300 && step(1) }, sticker(at(1))) : h('span', { class: 'dm-side' }),
          ),
          h('button', { class: 'dm-arrow', 'aria-label': 'Nächstes', disabled: r.pinned || n < 2, onclick: () => step(1) }, svg(icons.right)),
          h('button', {
            class: `dm-pin${r.pinned ? ' on' : ''}`, 'aria-pressed': String(r.pinned),
            title: r.pinned ? 'Lösen' : 'Fixieren', 'aria-label': r.pinned ? `${r.def.label} lösen` : `${r.def.label} fixieren`,
            onclick: () => { r.pinned = !r.pinned; draw(); },
          }, svg(icons.pin)),
        );
      }),
    );
  }

  // Swipe left/right on a row to step through it.
  let swipeX: number | null = null;
  let lastSwipe = 0; // a swipe must not also count as a tap on a neighbour
  const swipeStart = (e: PointerEvent) => { swipeX = e.clientX; };
  const swipeEnd = (e: PointerEvent, step: (d: number) => void) => {
    if (swipeX === null) return;
    const dx = e.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 40) { lastSwipe = Date.now(); step(dx < 0 ? 1 : -1); }
  };

  const openInCanvas = () => {
    const ids = rows.filter((r) => r.items.length).map((r) => r.items[r.index].id!);
    if (!ids.length) return;
    sessionStorage.setItem('canvas-preset', JSON.stringify(ids));
    location.hash = '#/canvas';
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Space' && !(e.target as HTMLElement).closest('input, select, button, textarea')) { e.preventDefault(); shuffle(); }
  };
  window.addEventListener('keydown', onKey);

  root.append(
    h('header', { class: 'page-head' },
      h('div', null, h('h1', null, 'Dress Me'), h('p', { class: 'lede' }, 'Mische Teile aus deinem Schrank. Fixiere, was bleiben soll, und misch den Rest neu.')),
      h('div', { class: 'page-actions' },
        h('button', { class: 'btn', onclick: shuffle, title: 'Leertaste' }, svg(icons.shuffle), 'Mischen'),
        h('button', { class: 'btn btn-primary', onclick: openInCanvas }, 'Als Collage öffnen'),
      ),
    ),
    controls,
    all.some((i) => !i.wish) || withWishes ? rowsBox : emptyState('Noch nichts zum Mischen', 'Füge zuerst ein paar Teile zu deinem Schrank hinzu.', h('a', { class: 'btn btn-primary', href: '#/schrank/neu' }, 'Teile hinzufügen')),
  );
  build();
  return () => window.removeEventListener('keydown', onKey);
}
