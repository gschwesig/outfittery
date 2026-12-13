import { db, getSetting, setSetting } from '../db';
import { h, toast, confirmDialog, today, isTouch } from '../ui';
import { exportBackup, importBackup, download } from '../backup';
import { findPlace, type Place } from '../weather';

export async function settingsView(root: HTMLElement) {
  const place = await getSetting<Place | null>('place', null);
  const persisted = (await navigator.storage?.persisted?.()) ?? false;
  const est = await navigator.storage?.estimate?.();
  const usedMb = est?.usage ? Math.round(est.usage / 1024 / 1024) : null;
  const counts = { items: await db.items.count(), outfits: await db.outfits.count() };

  const placeInput = h('input', { value: place?.name ?? '', placeholder: 'z. B. Wien' });
  const placeNote = h('p', { class: 'muted' }, place ? `Wetter für ${place.name}.` : 'Kein Ort eingetragen, daher zeigt der Planer kein Wetter.');
  const importInput = h('input', {
    type: 'file', accept: '.zip,application/zip', hidden: true,
    onchange: async () => {
      const f = importInput.files?.[0];
      importInput.value = '';
      if (!f) return;
      const ok = await confirmDialog('Backup wiederherstellen?', 'Alle aktuellen Teile, Outfits, Pläne und Reisen werden durch den Inhalt des Backups ersetzt.', 'Wiederherstellen');
      if (!ok) return;
      try {
        const r = await importBackup(f);
        toast(`Backup wiederhergestellt: ${r.items} Teile, ${r.outfits} Outfits`);
        location.hash = '#/schrank';
      } catch (e) {
        toast((e as Error).message || 'Das Backup konnte nicht gelesen werden.', 'error');
      }
    },
  });

  root.append(
    h('header', { class: 'page-head' }, h('h1', null, 'Einstellungen')),
    h('section', { class: 'panel settings-panel' },
      h('h2', null, 'Wetter im Planer'),
      h('p', null, 'Trag deinen Ort ein, dann zeigt der Planer die Temperaturen der Woche. Dafür wird nur der Ortsname an den Wetterdienst Open-Meteo geschickt.'),
      h('form', { class: 'row', onsubmit: async (e: Event) => {
        e.preventDefault();
        const q = placeInput.value.trim();
        if (!q) { await setSetting('place', null); placeNote.textContent = 'Kein Ort eingetragen, daher zeigt der Planer kein Wetter.'; toast('Ort entfernt'); return; }
        try {
          const p = await findPlace(q);
          if (!p) { toast(`„${q}“ wurde nicht gefunden`, 'error'); return; }
          await setSetting('place', p);
          placeInput.value = p.name;
          placeNote.textContent = `Wetter für ${p.name}.`;
          toast('Ort gespeichert');
        } catch {
          toast('Keine Verbindung zum Wetterdienst. Bist du online?', 'error');
        }
      } }, placeInput, h('button', { class: 'btn', type: 'submit' }, 'Ort speichern')),
      placeNote,
    ),
    h('section', { class: 'panel settings-panel' },
      h('h2', null, 'Backup'),
      h('p', null, `Deine ${counts.items} Teile und ${counts.outfits} Outfits liegen nur in dieser App auf diesem Gerät${usedMb !== null ? ` (ca. ${usedMb} MB)` : ''}. Sichere sie ab und zu als Datei, am besten in iCloud Drive.`),
      h('p', { class: 'muted' }, persisted ? 'Der Browser hat zugesagt, die Daten nicht automatisch zu löschen.' : 'Der Browser hat noch nicht zugesagt, die Daten dauerhaft zu behalten. Ein Backup ist deshalb besonders sinnvoll.'),
      h('div', { class: 'row' },
        backupButton(),
        h('button', { class: 'btn', onclick: () => importInput.click() }, 'Backup wiederherstellen'),
        importInput,
      ),
    ),
    h('section', { class: 'panel settings-panel' },
      h('h2', null, 'Alles löschen'),
      h('p', null, 'Entfernt alle Teile, Outfits, Pläne und Reisen aus dieser App. Das lässt sich nur mit einem Backup rückgängig machen.'),
      h('button', { class: 'btn btn-danger', onclick: async () => {
        if (!(await confirmDialog('Wirklich alles löschen?', 'Alle Teile, Outfits, Pläne und Reisen werden endgültig gelöscht.', 'Alles löschen'))) return;
        await Promise.all([db.items.clear(), db.outfits.clear(), db.plans.clear(), db.trips.clear()]);
        toast('Alle Daten gelöscht');
        location.hash = '#/schrank';
      } }, 'Alle Daten löschen'),
    ),
  );
}

/** Mac: one click downloads. iPhone: build first, then share to Files (Safari only allows sharing right after a tap). */
function backupButton() {
  const name = `outfittery-backup-${today()}.zip`;
  const canShareFiles = isTouch() && !!navigator.canShare?.({ files: [new File([''], 'x.zip', { type: 'application/zip' })] });
  let ready: File | null = null;
  const b = h('button', { class: 'btn btn-primary', onclick: async () => {
    if (ready) {
      try {
        await navigator.share({ files: [ready], title: 'Outfittery-Backup' });
        toast('Backup gesichert');
      } catch (err) {
        if ((err as Error).name !== 'AbortError') toast('Teilen hat nicht geklappt. Versuch es noch einmal.', 'error');
      }
      return;
    }
    b.disabled = true;
    b.textContent = 'Backup wird erstellt';
    try {
      const blob = await exportBackup();
      if (canShareFiles) {
        ready = new File([blob], name, { type: 'application/zip' });
        b.textContent = 'In Dateien sichern';
      } else {
        download(blob, name);
        toast('Backup heruntergeladen');
        b.textContent = 'Backup herunterladen';
      }
    } catch {
      toast('Das Backup konnte nicht erstellt werden.', 'error');
      b.textContent = canShareFiles ? 'Backup erstellen' : 'Backup herunterladen';
    } finally {
      b.disabled = false;
    }
  } }, canShareFiles ? 'Backup erstellen' : 'Backup herunterladen');
  return b;
}
