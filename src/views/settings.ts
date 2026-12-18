import { db, getSetting, setSetting } from '../db';
import { h, toast, confirmDialog, fmtDate, isoDate, modal } from '../ui';
import { readBackup, replaceWithBackup, mergeBackup, backupButton, lastBackupAt, markBackedUp, type BackupData } from '../backup';
import { findPlace, type Place } from '../weather';
import { showOnboarding } from '../onboarding';
import { APP_VERSION, showChangelog } from '../news';
import { RELEASES } from '../changelog';

export async function settingsView(root: HTMLElement) {
  const place = await getSetting<Place | null>('place', null);
  const recognizeOn = await getSetting<boolean>('recognize', true);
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
      let data: BackupData;
      try {
        data = await readBackup(f);
      } catch (e) {
        toast((e as Error).message || 'Das Backup konnte nicht gelesen werden.', 'error');
        return;
      }
      const hasData = (await db.items.count()) + (await db.outfits.count()) + (await db.trips.count()) > 0;
      const choice = hasData ? await askRestoreMode(data) : 'replace';
      if (!choice) return;
      try {
        if (choice === 'replace') {
          const r = await replaceWithBackup(data);
          markBackedUp(); // the data now matches a backup file
          toast(`Backup wiederhergestellt: ${r.items} Teile, ${r.outfits} Outfits`);
        } else {
          const r = await mergeBackup(data);
          const parts = [
            r.items && `${r.items} ${r.items === 1 ? 'Teil' : 'Teile'}`,
            r.outfits && `${r.outfits} ${r.outfits === 1 ? 'Outfit' : 'Outfits'}`,
            r.plans && `${r.plans} ${r.plans === 1 ? 'geplanter Tag' : 'geplante Tage'}`,
            r.trips && `${r.trips} ${r.trips === 1 ? 'Reise' : 'Reisen'}`,
          ].filter(Boolean);
          toast(parts.length ? `Hinzugefügt: ${parts.join(', ')}` : 'Nichts Neues: Alles aus dem Backup war schon da.');
        }
        location.hash = '#/schrank';
      } catch (e) {
        console.error(e);
        toast('Das Backup konnte nicht eingespielt werden. Deine Daten sind unverändert.', 'error');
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
    h('section', { class: 'panel settings-panel', 'data-tour': 'recognize' },
      h('h2', null, 'Teile automatisch erkennen'),
      h('p', null, 'Beim Hinzufügen schlägt die App Kategorie, Farbe und Namen vor, zum Beispiel „Blaue Bluse“. Das passiert auf deinem Gerät: Die Fotos werden nirgends hingeschickt. Beim ersten Mal wird dafür einmalig ein Modell geladen (etwa 60 MB).'),
      h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: recognizeOn, onchange: async (e: Event) => {
          const on = (e.target as HTMLInputElement).checked;
          await setSetting('recognize', on);
          toast(on ? 'Erkennung an' : 'Erkennung aus');
        } }),
        'Vorschläge beim Hinzufügen'),
    ),
    h('section', { class: 'panel settings-panel', 'data-tour': 'backup' },
      h('h2', null, 'Backup'),
      h('p', null, `Deine ${counts.items} Teile und ${counts.outfits} Outfits liegen nur in dieser App auf diesem Gerät${usedMb !== null ? ` (ca. ${usedMb} MB)` : ''}. Sichere sie ab und zu als Datei, am besten in iCloud Drive.`),
      h('p', null, lastBackupAt() ? `Letztes Backup: ${fmtDate(isoDate(new Date(lastBackupAt()!)), { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Du hast noch kein Backup gemacht.'),
      h('p', { class: 'muted' }, persisted ? 'Der Browser hat zugesagt, die Daten nicht automatisch zu löschen.' : 'Der Browser hat noch nicht zugesagt, die Daten dauerhaft zu behalten. Ein Backup ist deshalb besonders sinnvoll.'),
      h('div', { class: 'row', 'data-tour': 'backup-actions' },
        backupButton(),
        h('button', { class: 'btn', onclick: () => importInput.click() }, 'Backup einspielen'),
        importInput,
      ),
    ),
    h('section', { class: 'panel settings-panel', 'data-tour': 'about' },
      h('h2', null, 'Über schraenk'),
      h('p', null, `Version ${APP_VERSION}${RELEASES[0] ? ` vom ${fmtDate(RELEASES[0].date, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.`),
      h('p', { class: 'muted' },
        'schraenk ist freie Software unter der ',
        h('a', { href: 'https://github.com/gschwesig/schraenk/blob/main/LICENSE', target: '_blank', rel: 'noopener' }, 'GNU AGPL 3.0'),
        '. Den ',
        h('a', { href: 'https://github.com/gschwesig/schraenk', target: '_blank', rel: 'noopener' }, 'Quellcode'),
        ' gibt es auf GitHub, die ',
        h('a', { href: '../THIRD_PARTY_LICENSES.txt', target: '_blank', rel: 'noopener' }, 'Lizenzen der verwendeten Bibliotheken und Modelle'),
        ' hier.',
      ),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => showChangelog() }, 'Neuigkeiten'),
        h('button', { class: 'btn', 'data-tour': 'intro', onclick: () => showOnboarding() }, 'Einführung ansehen'),
        h('a', { class: 'btn', href: '../?info', target: '_blank', rel: 'noopener' }, 'Startseite'),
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


/** Ask how to restore: add what's missing, or replace everything. */
function askRestoreMode(data: BackupData): Promise<'merge' | 'replace' | null> {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const from = data.exportedAt ? ` vom ${new Date(data.exportedAt).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}` : '';
  let choice: 'merge' | 'replace' | null = null;
  return new Promise((resolve) => {
    const close = modal(
      h('div', { class: 'confirm restore' },
        h('h2', null, 'Backup einspielen'),
        h('p', null, `Das Backup${from} enthält ${n(data.items.length, 'Teil', 'Teile')}, ${n(data.outfits.length, 'Outfit', 'Outfits')} und ${n(data.trips.length, 'Reise', 'Reisen')}.`),
        h('div', { class: 'restore-options' },
          h('button', { class: 'restore-option restore-option-primary', autofocus: true, onclick: () => { choice = 'merge'; close(); } },
            h('strong', null, 'Zusammenführen'),
            h('span', null, 'Fügt hinzu, was hier noch fehlt. Alles, was schon da ist, bleibt unverändert. Doppelte Einträge entstehen nicht.')),
          h('button', { class: 'restore-option', onclick: async () => {
            const ok = await confirmDialog('Wirklich alles ersetzen?', 'Alle aktuellen Teile, Outfits, Pläne und Reisen werden gelöscht und durch das Backup ersetzt.', 'Alles ersetzen');
            if (ok) { choice = 'replace'; close(); }
          } },
            h('strong', null, 'Alles ersetzen'),
            h('span', null, 'Löscht alles, was gerade in der App ist, und stellt genau den Stand des Backups her.')),
        ),
      ),
      { onClose: () => resolve(choice) },
    );
  });
}
