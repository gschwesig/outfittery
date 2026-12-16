import { db, type Plan } from '../db';
import { h, fill, svg, icons, blobUrl, isoDate, parseIso, addDays, today, fmtDate, toast } from '../ui';
import { imgSrc } from '../heal';
import { pickOutfit, sticker, outfitThumb } from '../pickers';
import { weatherByDate } from '../weather';
import { openOutfit } from './outfits';

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function monday(d: Date) {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export async function plannerView(root: HTMLElement, _p: Record<string, string>, query: URLSearchParams) {
  let selected = query.get('datum') ?? today();
  let weekStart = monday(parseIso(selected));
  const weather = await weatherByDate();

  const head = h('header', { class: 'page-head' });
  const strip = h('div', { class: 'week' });
  const body = h('div', { class: 'plan-body' });
  const upcoming = h('section', { class: 'upcoming' });
  root.append(head, strip, body, upcoming);

  async function draw() {
    const days = Array.from({ length: 7 }, (_, i) => isoDate(addDays(weekStart, i)));
    const plans = new Map((await db.plans.where('date').between(days[0], days[6], true, true).toArray()).map((p) => [p.date, p]));
    const outfitIds = [...plans.values()].map((p) => p.outfitId);
    const outfits = new Map((await db.outfits.bulkGet(outfitIds)).filter(Boolean).map((o) => [o!.id!, o!]));
    const t = today();

    const monthLabel = addDays(weekStart, 3).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
    fill(head, 
      h('h1', null, 'Planer'),
      h('div', { class: 'page-actions' },
        h('span', { class: 'week-label' }, monthLabel),
        h('button', { class: 'icon-btn', 'aria-label': 'Vorherige Woche', onclick: () => { weekStart = addDays(weekStart, -7); draw(); } }, svg(icons.left)),
        h('button', { class: 'btn btn-sm', onclick: () => { selected = t; weekStart = monday(new Date()); draw(); } }, 'Heute'),
        h('button', { class: 'icon-btn', 'aria-label': 'Nächste Woche', onclick: () => { weekStart = addDays(weekStart, 7); draw(); } }, svg(icons.right)),
      ),
    );

    fill(strip, 
      ...days.map((d, i) => {
        const p = plans.get(d);
        const o = p && outfits.get(p.outfitId);
        const w = weather.get(d);
        return h('button', {
          class: `day${d === selected ? ' on' : ''}${d === t ? ' today' : ''}`,
          'aria-pressed': String(d === selected),
          'aria-label': fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }),
          onclick: () => { selected = d; draw(); },
        },
          h('span', { class: 'day-name' }, WEEKDAYS[i]),
          h('span', { class: 'day-num' }, String(parseIso(d).getDate())),
          o ? h('span', { class: 'day-thumb' }, outfitThumb(o)) : h('span', { class: 'day-thumb day-thumb-empty' }),
          w ? h('span', { class: 'day-weather' }, `${w.max}° / ${w.min}°`) : null,
          p?.worn ? h('span', { class: 'day-worn', 'aria-label': 'getragen' }, svg(icons.check)) : null,
        );
      }),
    );

    const plan = plans.get(selected);
    const outfit = plan && outfits.get(plan.outfitId);
    const w = weather.get(selected);
    const dateLong = fmtDate(selected, { weekday: 'long', day: 'numeric', month: 'long' });
    const assign = async (outfitId: number) => {
      await db.plans.put({ date: selected, outfitId, worn: plan?.worn ?? false });
      draw();
    };

    if (outfit && plan) {
      const items = (await db.items.bulkGet(outfit.itemIds)).filter(Boolean);
      fill(body, 
        h('div', { class: 'plan-card' },
          h('button', { class: 'plan-img', onclick: () => openOutfit(outfit), 'aria-label': 'Outfit öffnen' },
            h('img', { class: outfit.type === 'photo' ? 'is-photo' : '', src: blobUrl(outfit.photo ?? outfit.thumbnail), 'data-src': imgSrc('outfits', outfit.id, outfit.photo ? 'photo' : 'thumbnail'), alt: outfit.name }),
            outfit.type === 'photo' && items.length
              ? h('div', { class: 'plan-items' }, items.slice(0, 6).map((i) => h('div', { class: 'plan-item' }, sticker(i!))))
              : null,
          ),
        ),
        h('div', { class: 'plan-side' },
          h('h2', null, dateLong),
          w ? h('p', { class: 'weather' }, `${w.label}, ${w.max}° / ${w.min}°`) : null,
          h('p', { class: 'plan-name' }, outfit.name || 'Ohne Namen'),
          h('label', { class: 'check check-lg' },
            h('input', { type: 'checkbox', checked: plan.worn, onchange: async (e: Event) => {
              const worn = (e.target as HTMLInputElement).checked;
              await db.plans.update(selected, { worn } as Partial<Plan>);
              toast(worn ? 'Als getragen markiert' : 'Nicht mehr als getragen markiert');
              draw();
            } }),
            'Getragen'),
          h('div', { class: 'stack' },
            h('button', { class: 'btn', onclick: async () => { const id = await pickOutfit(); if (id) assign(id); } }, 'Anderes Outfit wählen'),
            h('button', { class: 'btn', onclick: () => shuffleFor(assign, plan.outfitId) }, svg(icons.shuffle), 'Zufällig tauschen'),
            h('button', { class: 'btn btn-danger-quiet', onclick: async () => { await db.plans.delete(selected); draw(); } }, 'Aus dem Planer entfernen'),
          ),
        ),
      );
    } else {
      fill(body, 
        h('div', { class: 'plan-empty' },
          h('h2', null, dateLong),
          w ? h('p', { class: 'weather' }, `${w.label}, ${w.max}° / ${w.min}°`) : null,
          h('p', { class: 'muted' }, selected < t ? 'Was hattest du an?' : selected === t ? 'Was trägst du heute?' : 'Was willst du an diesem Tag tragen?'),
          h('div', { class: 'plan-options' },
            h('button', { class: 'plan-option', onclick: async () => { const id = await pickOutfit(); if (id) assign(id); } },
              svg(icons.outfits, 'icon icon-lg'), h('strong', null, 'Outfit wählen'), h('span', null, 'Aus deinen gespeicherten Outfits')),
            h('button', { class: 'plan-option', onclick: () => shuffleFor(assign) },
              svg(icons.shuffle, 'icon icon-lg'), h('strong', null, 'Zufällig'), h('span', null, 'Ein Outfit, das du länger nicht hattest')),
            h('a', { class: 'plan-option', href: `#/foto-outfit?datum=${selected}` },
              svg(icons.camera, 'icon icon-lg'), h('strong', null, 'Tagesfoto hochladen'), h('span', null, 'Foto von dir im heutigen Outfit')),
          ),
        ),
      );
    }

    // Upcoming planned days
    const next = await db.plans.where('date').above(t).limit(8).toArray();
    const nextOutfits = new Map((await db.outfits.bulkGet(next.map((p) => p.outfitId))).filter(Boolean).map((o) => [o!.id!, o!]));
    fill(upcoming, 
      ...(next.length
        ? [h('h2', null, 'Als Nächstes geplant'),
           h('div', { class: 'upcoming-row' },
             next.map((p) => {
               const o = nextOutfits.get(p.outfitId);
               return o ? h('button', { class: 'upcoming-item', onclick: () => { selected = p.date; weekStart = monday(parseIso(p.date)); draw(); } },
                 outfitThumb(o), h('span', null, fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))) : null;
             }))]
        : []),
    );
  }

  async function shuffleFor(assign: (id: number) => void, exclude?: number) {
    const outfits = await db.outfits.toArray();
    if (!outfits.length) { toast('Leg zuerst ein Outfit an', 'error'); return; }
    const since = isoDate(addDays(new Date(), -14));
    const recent = new Set((await db.plans.where('date').above(since).toArray()).map((p) => p.outfitId));
    let pool = outfits.filter((o) => o.id !== exclude && !recent.has(o.id!));
    if (!pool.length) pool = outfits.filter((o) => o.id !== exclude);
    if (!pool.length) pool = outfits;
    assign(pool[Math.floor(Math.random() * pool.length)].id!);
  }

  await draw();
}
