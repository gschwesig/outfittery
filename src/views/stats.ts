import { db, CATEGORIES, categoryLabel, wearStats, owned, type Item } from '../db';
import { h, emptyState, fmtMoney, fmtDate, isoDate, addDays } from '../ui';
import { sticker } from '../pickers';

export async function statsView(root: HTMLElement) {
  const [all, outfits, stats] = await Promise.all([db.items.toArray(), db.outfits.toArray(), wearStats()]);
  const items = owned(all);
  root.append(h('header', { class: 'page-head' }, h('h1', null, 'Statistik')));
  if (!items.length) {
    root.append(emptyState('Noch keine Zahlen', 'Sobald dein Schrank gefüllt ist und du Outfits im Planer als getragen markierst, siehst du hier, was du wirklich trägst.',
      h('a', { class: 'btn btn-primary', href: '#/schrank/neu' }, 'Teile hinzufügen')));
    return;
  }

  const priced = items.filter((i) => i.price);
  const value = priced.reduce((s, i) => s + (i.price ?? 0), 0);
  const wornItems = items.filter((i) => stats.count.get(i.id!));
  const usage = Math.round((wornItems.length / items.length) * 100);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const newItems = items.filter((i) => i.createdAt >= monthStart.getTime());
  const cutoff = isoDate(addDays(new Date(), -60));

  const tile = (label: string, value: string, note: string) =>
    h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, label), h('strong', { class: 'stat-value' }, value), h('span', { class: 'stat-note' }, note));

  // Cost per wear: priced items, cheapest per wear last
  const cpw = priced
    .map((i) => ({ i, worn: stats.count.get(i.id!) ?? 0 }))
    .sort((a, b) => (b.worn ? b.i.price! / b.worn : Infinity) - (a.worn ? a.i.price! / a.worn : Infinity) || b.i.price! - a.i.price!)
    .slice(0, 6);

  const forgotten = items
    .filter((i) => (stats.last.get(i.id!) ?? '') < cutoff && i.createdAt < addDays(new Date(), -14).getTime())
    .sort((a, b) => (stats.last.get(a.id!) ?? '').localeCompare(stats.last.get(b.id!) ?? ''))
    .slice(0, 8);

  const perCat = CATEGORIES.map((c) => ({ c, n: items.filter((i) => i.category === c.id).length, worn: wornItems.filter((i) => i.category === c.id).length })).filter((x) => x.n);
  const maxN = Math.max(...perCat.map((x) => x.n));

  const itemRow = (i: Item, note: string) =>
    h('li', { class: 'stat-item' }, h('div', { class: 'stat-item-img' }, sticker(i)),
      h('div', null, h('strong', null, i.name || categoryLabel(i.category)), h('span', { class: 'muted' }, note)));

  root.append(
    h('section', { class: 'stats-hero' },
      h('div', { class: 'usage' },
        h('span', { class: 'stat-label' }, 'Nutzungsgrad'),
        h('strong', { class: 'usage-value' }, `${usage} %`),
        h('div', { class: 'meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(usage), 'aria-label': 'Nutzungsgrad' },
          h('div', { class: 'meter-fill', style: { width: `${usage}%` } })),
        h('p', { class: 'muted' }, `Du hast ${wornItems.length} von ${items.length} Teilen mindestens einmal getragen.`),
      ),
      h('div', { class: 'stat-grid' },
        tile('Schrankwert', priced.length ? fmtMoney(value) : '–', priced.length < items.length ? `Preise bei ${priced.length} von ${items.length} Teilen eingetragen` : `${items.length} Teile`),
        tile('Getragene Outfits', `${stats.wornOutfits.size} / ${outfits.length}`, 'Outfits, die mindestens einmal im Planer als getragen markiert sind'),
        tile('Neu diesen Monat', `+${newItems.length}`, newItems.length === 1 ? 'Teil hinzugefügt' : 'Teile hinzugefügt'),
      ),
    ),
    h('section', { class: 'stats-cols' },
      h('div', { class: 'panel' },
        h('h2', null, 'Nach Kategorie'),
        h('p', { class: 'muted' }, 'Anzahl der Teile; der dunkle Teil des Balkens wurde schon getragen.'),
        h('ul', { class: 'bars' },
          perCat.map((x) =>
            h('li', { class: 'bar-row', title: `${x.c.label}: ${x.n} Teile, ${x.worn} davon getragen` },
              h('span', { class: 'bar-label' }, x.c.label),
              h('div', { class: 'bar-track' },
                h('div', { class: 'bar', style: { width: `${(x.n / maxN) * 100}%` } },
                  h('div', { class: 'bar-worn', style: { width: `${x.n ? (x.worn / x.n) * 100 : 0}%` } }))),
              h('span', { class: 'bar-value' }, `${x.worn} / ${x.n}`),
            ))),
      ),
      h('div', { class: 'panel' },
        h('h2', null, 'Kosten pro Tragen'),
        cpw.length
          ? h('ul', { class: 'stat-items' }, cpw.map(({ i, worn }) =>
              itemRow(i, worn ? `${fmtMoney(i.price! / worn)} pro Tragen (${fmtMoney(i.price!)}, ${worn}-mal)` : `${fmtMoney(i.price!)}, noch nie getragen`)))
          : h('p', { class: 'muted' }, 'Trag bei deinen Teilen Preise ein, dann siehst du hier, was sich lohnt.'),
      ),
      h('div', { class: 'panel' },
        h('h2', null, 'Lange nicht getragen'),
        forgotten.length
          ? h('ul', { class: 'stat-items' }, forgotten.map((i) => {
              const last = stats.last.get(i.id!);
              return itemRow(i, last ? `Zuletzt am ${fmtDate(last, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Noch nie getragen');
            }))
          : h('p', { class: 'muted' }, items.some((i) => i.createdAt < addDays(new Date(), -14).getTime())
            ? 'Alles, was länger als zwei Wochen im Schrank ist, hast du in den letzten 60 Tagen getragen.'
            : 'Deine Teile sind alle neu. Hier erscheinen später Teile, die du länger als 60 Tage nicht getragen hast.'),
      ),
    ),
  );
}
