import { db, type Trip, type TripDay } from '../db';
import { h, fill, svg, icons, emptyState, modal, toast, confirmDialog, isoDate, parseIso, addDays, today, fmtDate } from '../ui';
import { pickOutfit, outfitThumb } from '../pickers';
import { field } from './closet';

function daysBetween(start: string, end: string, keep: TripDay[] = []): TripDay[] {
  const byDate = new Map(keep.map((d) => [d.date, d]));
  const out: TripDay[] = [];
  for (let d = parseIso(start); isoDate(d) <= end && out.length < 60; d = addDays(d, 1)) {
    const key = isoDate(d);
    out.push(byDate.get(key) ?? { date: key });
  }
  return out;
}

const range = (t: Trip) =>
  `${fmtDate(t.start, { day: 'numeric', month: 'short' })} – ${fmtDate(t.end, { day: 'numeric', month: 'short', year: 'numeric' })}`;

/** Create or edit trip details. Resolves with the trip id when saved. */
function editTrip(trip?: Trip): Promise<number | null> {
  const t0 = today();
  const f = {
    name: h('input', { value: trip?.name ?? '', placeholder: 'z. B. Wochenende in Paris', required: true }),
    start: h('input', { type: 'date', value: trip?.start ?? t0 }),
    end: h('input', { type: 'date', value: trip?.end ?? isoDate(addDays(new Date(), 2)) }),
    location: h('input', { value: trip?.location ?? '', placeholder: 'z. B. Paris' }),
    note: h('textarea', { rows: '3', placeholder: 'z. B. Hochzeit am Samstag, Abendessen schick' }),
  };
  f.note.value = trip?.note ?? '';
  const error = h('p', { class: 'error', hidden: true });
  let saved: number | null = null;
  return new Promise((resolve) => {
    const close = modal(
      h('form', { class: 'trip-form', onsubmit: async (e: Event) => {
        e.preventDefault();
        if (!f.name.value.trim()) { error.textContent = 'Gib der Reise einen Namen.'; error.hidden = false; return; }
        if (!f.start.value || !f.end.value || f.end.value < f.start.value) { error.textContent = 'Das Enddatum muss nach dem Startdatum liegen.'; error.hidden = false; return; }
        const data = {
          name: f.name.value.trim(), start: f.start.value, end: f.end.value,
          location: f.location.value.trim(), note: f.note.value.trim(),
          days: daysBetween(f.start.value, f.end.value, trip?.days),
          packed: trip?.packed ?? [],
        };
        if (trip?.id) { await db.trips.update(trip.id, data); saved = trip.id; }
        else saved = await db.trips.add(data);
        close();
      } },
        h('h2', null, trip ? 'Reise bearbeiten' : 'Neue Reise'),
        h('div', { class: 'form-grid' },
          field('Name', f.name, true), field('Von', f.start), field('Bis', f.end),
          field('Ort', f.location, true), field('Notiz', f.note, true)),
        error,
        h('div', { class: 'row-end' }, h('button', { class: 'btn btn-primary', type: 'submit' }, trip ? 'Änderungen speichern' : 'Reise anlegen')),
      ),
      { onClose: () => resolve(saved) },
    );
  });
}

export async function tripsView(root: HTMLElement) {
  const trips = await db.trips.orderBy('start').reverse().toArray();
  const outfitIds = trips.flatMap((t) => t.days.map((d) => d.outfitId).filter((x): x is number => !!x));
  const outfits = new Map((await db.outfits.bulkGet(outfitIds)).filter(Boolean).map((o) => [o!.id!, o!]));
  const t0 = today();

  const create = async () => { const id = await editTrip(); if (id) location.hash = `#/reise/${id}`; };

  root.append(
    h('header', { class: 'page-head' },
      h('h1', null, 'Reisen'),
      h('div', { class: 'page-actions' }, h('button', { class: 'btn btn-primary', onclick: create }, svg(icons.plus), 'Neue Reise')),
    ),
    trips.length
      ? h('div', { class: 'trip-list' },
          trips.map((t) => {
            const planned = t.days.filter((d) => d.outfitId);
            const past = t.end < t0;
            return h('a', { class: `trip-card${past ? ' past' : ''}`, href: `#/reise/${t.id}` },
              h('div', { class: 'trip-thumbs' },
                planned.slice(0, 4).map((d) => { const o = outfits.get(d.outfitId!); return o ? outfitThumb(o) : null; }),
              ),
              h('div', { class: 'trip-info' },
                h('h3', null, t.name),
                h('p', { class: 'muted' }, [range(t), t.location].filter(Boolean).join(', ')),
                h('p', { class: 'muted' }, `${planned.length} von ${t.days.length} Tagen geplant`),
              ),
            );
          }))
      : emptyState('Noch keine Reisen', 'Plane für jeden Reisetag ein Outfit. Die Packliste entsteht dann von selbst.',
          h('button', { class: 'btn btn-primary', onclick: create }, 'Erste Reise anlegen')),
  );
}

export async function tripView(root: HTMLElement, params: Record<string, string>) {
  const id = Number(params.id);
  const draw = async () => {
    const trip = await db.trips.get(id);
    if (!trip) { location.hash = '#/reisen'; return; }
    const outfits = new Map((await db.outfits.bulkGet(trip.days.map((d) => d.outfitId ?? -1))).filter(Boolean).map((o) => [o!.id!, o!]));
    const itemCount = new Set(trip.days.flatMap((d) => (d.outfitId ? outfits.get(d.outfitId)?.itemIds ?? [] : []))).size;

    const setDay = async (date: string, outfitId?: number) => {
      trip.days = trip.days.map((d) => (d.date === date ? { date, outfitId } : d));
      await db.trips.update(id, { days: trip.days });
      draw();
    };

    fill(root, 
      h('header', { class: 'page-head' },
        h('div', null,
          h('a', { class: 'back', href: '#/reisen' }, svg(icons.left), 'Reisen'),
          h('h1', null, trip.name),
          h('p', { class: 'lede' }, [range(trip), trip.location].filter(Boolean).join(', ')),
          trip.note ? h('p', { class: 'trip-note' }, trip.note) : null,
        ),
        h('div', { class: 'page-actions' },
          h('button', { class: 'btn', onclick: async () => { if (await editTrip(trip)) draw(); } }, svg(icons.edit), 'Bearbeiten'),
          h('a', { class: 'btn btn-primary', href: `#/reise/${id}/packliste` }, svg(icons.trips), `Packliste${itemCount ? ` (${itemCount})` : ''}`),
        ),
      ),
      h('div', { class: 'trip-days' },
        trip.days.map((d) => {
          const o = d.outfitId ? outfits.get(d.outfitId) : undefined;
          return h('div', { class: 'trip-day' },
            h('span', { class: 'trip-day-date' }, fmtDate(d.date, { weekday: 'short', day: 'numeric', month: 'short' })),
            o
              ? h('button', { class: 'trip-day-outfit', onclick: async () => { const nid = await pickOutfit(`Outfit für ${fmtDate(d.date, { weekday: 'long' })}`); if (nid) setDay(d.date, nid); } },
                  outfitThumb(o), h('span', null, o.name || 'Ohne Namen'))
              : h('button', { class: 'trip-day-empty', onclick: async () => { const nid = await pickOutfit(`Outfit für ${fmtDate(d.date, { weekday: 'long' })}`); if (nid) setDay(d.date, nid); } },
                  svg(icons.plus, 'icon icon-lg'), 'Outfit wählen'),
            o ? h('button', { class: 'btn btn-quiet btn-sm', onclick: () => setDay(d.date) }, 'Entfernen') : null,
          );
        }),
      ),
      h('div', { class: 'row-start' },
        h('button', { class: 'btn btn-danger-quiet', onclick: async () => {
          if (!(await confirmDialog('Reise löschen?', `„${trip.name}“ und ihre Packliste werden gelöscht. Outfits und Teile bleiben.`, 'Löschen'))) return;
          await db.trips.delete(id);
          toast('Reise gelöscht');
          location.hash = '#/reisen';
        } }, svg(icons.trash), 'Reise löschen'),
      ),
    );
  };
  await draw();
}
