import { db, deleteOutfit, type Outfit } from '../db';
import { h, fill, svg, icons, chips, emptyState, modal, toast, confirmDialog, blobUrl, isoDate, fmtDate } from '../ui';
import { imgSrc } from '../heal';
import { outfitThumb, sticker } from '../pickers';

export async function outfitsView(root: HTMLElement) {
  const outfits = await db.outfits.orderBy('updatedAt').reverse().toArray();
  let type: 'alle' | 'collage' | 'photo' = 'alle';
  let tag = '';
  const allTags = [...new Set(outfits.flatMap((o) => o.tags))].sort();

  const grid = h('div', { class: 'outfit-grid' });
  const filters = h('div', { class: 'filter-row' });

  const draw = () => {
    fill(filters, 
      chips(
        [{ id: 'alle', label: 'Alle' }, { id: 'collage', label: 'Collagen' }, { id: 'photo', label: 'Fotos' }],
        type,
        (t) => { type = t; draw(); },
      ),
      allTags.length
        ? chips([{ id: '', label: 'Alle Tags' }, ...allTags.map((t) => ({ id: t, label: `#${t}` }))], tag, (t) => { tag = t; draw(); })
        : null,
    );
    const list = outfits.filter((o) => (type === 'alle' || o.type === type) && (!tag || o.tags.includes(tag)));
    if (!outfits.length) {
      fill(grid, 
        emptyState(
          'Noch keine Outfits',
          'Stell aus deinem Schrank eine Collage zusammen oder lade ein Foto von dir im ganzen Outfit hoch.',
          h('div', { class: 'row' },
            h('a', { class: 'btn btn-primary', href: '#/canvas' }, 'Collage erstellen'),
            h('a', { class: 'btn', href: '#/foto-outfit' }, 'Foto hochladen')),
        ),
      );
      return;
    }
    fill(grid, 
      ...(list.length
        ? list.map((o) =>
            h('button', { class: 'outfit-card', onclick: () => openOutfit(o) },
              outfitThumb(o),
              h('span', { class: 'outfit-card-name' }, o.name || 'Ohne Namen'),
            ),
          )
        : [emptyState('Nichts gefunden', 'Kein Outfit passt zu diesem Filter.')]),
    );
  };

  root.append(
    h('header', { class: 'page-head' },
      h('h1', null, 'Outfits'),
      h('div', { class: 'page-actions' },
        h('a', { class: 'btn', href: '#/foto-outfit' }, svg(icons.camera), 'Outfit aus Foto'),
        h('a', { class: 'btn btn-primary', href: '#/canvas' }, svg(icons.plus), 'Neue Collage'),
      ),
    ),
    filters,
    grid,
  );
  draw();
}

export async function openOutfit(o: Outfit) {
  const items = (await db.items.bulkGet(o.itemIds)).filter(Boolean);
  const plans = await db.plans.where('outfitId').equals(o.id!).sortBy('date');
  const worn = plans.filter((p) => p.worn);
  const editHref = o.type === 'collage' ? `#/canvas/${o.id}` : `#/foto-outfit/${o.id}`;

  const close = modal(
    h('div', { class: 'outfit-detail' },
      h('img', { class: `outfit-detail-img ${o.type === 'photo' ? 'is-photo' : ''}`, src: blobUrl(o.photo ?? o.thumbnail), 'data-src': imgSrc('outfits', o.id, o.photo ? 'photo' : 'thumbnail'), alt: o.name }),
      h('div', { class: 'outfit-detail-side' },
        h('h2', null, o.name || 'Ohne Namen'),
        h('p', { class: 'muted' },
          (o.type === 'photo' ? 'Foto-Outfit' : 'Collage') +
          (worn.length ? `, ${worn.length}-mal getragen, zuletzt am ${fmtDate(worn[worn.length - 1].date, { day: 'numeric', month: 'long' })}` : ', noch nicht getragen')),
        o.tags.length ? h('p', { class: 'tags' }, o.tags.map((t) => h('span', { class: 'tag' }, `#${t}`))) : null,
        items.length
          ? h('div', { class: 'mini-items' }, items.map((i) => h('div', { class: 'mini-item', title: i!.name }, sticker(i!))))
          : null,
        h('div', { class: 'stack' },
          h('button', { class: 'btn', onclick: async () => {
            await db.plans.put({ date: isoDate(new Date()), outfitId: o.id!, worn: true });
            toast('Für heute als getragen eingetragen');
            close();
          } }, svg(icons.check), 'Heute getragen'),
          h('a', { class: 'btn', href: editHref, onclick: () => close() }, svg(icons.edit), 'Bearbeiten'),
          o.type === 'collage'
            ? h('a', { class: 'btn', href: `#/canvas/${o.id}?kopie=1`, onclick: () => close() }, svg(icons.copy), 'Als Kopie bearbeiten')
            : null,
          h('button', { class: 'btn btn-danger-quiet', onclick: async () => {
            const ok = await confirmDialog('Outfit löschen?', `„${o.name || 'Ohne Namen'}“ wird gelöscht und aus Planer und Reisen entfernt. Die Teile im Schrank bleiben.`, 'Löschen');
            if (!ok) return;
            await deleteOutfit(o.id!);
            close();
            toast('Outfit gelöscht');
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          } }, svg(icons.trash), 'Löschen'),
        ),
      ),
    ),
    { wide: true },
  );
}
