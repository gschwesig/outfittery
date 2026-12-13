import { db } from './db';
import { h, svg, icons, fill, modal, isIOS } from './ui';

const KEY_SEEN = 'outfittery.onboarded';

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isSafari = () => /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS/.test(navigator.userAgent);

interface Step {
  title: string;
  body: () => (HTMLElement | string)[];
}

const feature = (icon: string, title: string, text: string) =>
  h('li', { class: 'onb-feature' }, svg(icon), h('div', null, h('strong', null, title), h('span', null, text)));

function installHint(): (HTMLElement | string)[] {
  if (isIOS()) {
    return [
      h('p', null, 'Leg Outfittery auf deinen Home-Bildschirm. Dann startet sie wie eine richtige App, im Vollbild und auch offline.'),
      h('ol', { class: 'onb-steps' },
        h('li', null, 'Tippe in Safari unten auf das Teilen-Symbol.'),
        h('li', null, 'Wähle „Zum Home-Bildschirm“.'),
        h('li', null, 'Öffne Outfittery ab jetzt über das neue Symbol.'),
      ),
      h('p', { class: 'muted' }, 'Wichtig: Die App auf dem Home-Bildschirm hat ihre eigenen Daten. Fang am besten gleich dort an.'),
    ];
  }
  if (isSafari()) {
    return [
      h('p', null, 'Leg Outfittery ins Dock. Dann startet sie wie eine richtige App, auch offline.'),
      h('ol', { class: 'onb-steps' },
        h('li', null, 'Wähle in Safari oben in der Menüleiste „Ablage“.'),
        h('li', null, 'Klicke auf „Zum Dock hinzufügen“.'),
        h('li', null, 'Öffne Outfittery ab jetzt aus dem Dock oder dem Launchpad.'),
      ),
      h('p', { class: 'muted' }, 'Wichtig: Die App im Dock hat ihre eigenen Daten. Fang am besten gleich dort an.'),
    ];
  }
  return [
    h('p', null, 'Du kannst Outfittery als App installieren. Dann startet sie in einem eigenen Fenster, auch offline.'),
    h('p', null, 'Such im Menü deines Browsers nach „Installieren“ oder „App installieren“.'),
  ];
}

function steps(): Step[] {
  const list: Step[] = [
    {
      title: 'Willkommen bei Outfittery',
      body: () => [
        h('p', { class: 'onb-lede' }, 'Dein Kleiderschrank, digital. Fotografiere deine Kleidung, stell Outfits zusammen und plane, was du wann trägst.'),
        h('p', null, 'Es gibt kein Konto und keine Cloud. Alle Fotos und Daten bleiben auf diesem Gerät.'),
      ],
    },
    {
      title: 'Zuerst kommt der Schrank',
      body: () => [
        h('p', null, 'Lade Fotos von Kleidung, Schuhen und Accessoires hoch, gern viele auf einmal. Der Hintergrund wird automatisch entfernt, direkt auf deinem Gerät.'),
        h('ul', { class: 'onb-features' },
          feature(icons.camera, 'Fotografieren oder auswählen', 'Am besten jedes Teil einzeln, auf ruhigem Untergrund.'),
          feature(icons.edit, 'Ordnen', 'Kategorie, Farbe, Marke und Preis helfen später beim Suchen und in der Statistik.'),
        ),
      ],
    },
    {
      title: 'Dann wird kombiniert',
      body: () => [
        h('ul', { class: 'onb-features' },
          feature(icons.outfits, 'Outfits', 'Leg Teile als Collage zusammen oder lade ein Foto von dir im Outfit hoch.'),
          feature(icons.shuffle, 'Dress Me', 'Mische Oberteile, Hosen und Schuhe, bis dir eine Kombination gefällt.'),
          feature(icons.planner, 'Planer', 'Plane die Woche, mit Wetter für deinen Ort.'),
          feature(icons.trips, 'Reisen', 'Outfits pro Reisetag, die Packliste entsteht von selbst.'),
          feature(icons.stats, 'Statistik', 'Was du oft trägst, was nie, und was dich jedes Tragen kostet.'),
        ),
      ],
    },
  ];
  if (!isStandalone()) list.push({ title: 'Als App öffnen', body: installHint });
  list.push({
    title: 'Mach ab und zu ein Backup',
    body: () => [
      h('p', null, 'Weil alles nur auf diesem Gerät liegt, gehen die Daten verloren, wenn das Gerät verloren geht oder der Browser sie löscht.'),
      h('p', null, 'Sichere sie deshalb in den Einstellungen als Datei, am besten in iCloud Drive. Die App erinnert dich daran.'),
      h('p', { class: 'muted' }, 'iPhone und Mac haben getrennte Daten. Mit einem Backup nimmst du deinen Schrank auf das andere Gerät mit.'),
    ],
  });
  return list;
}

/** Shows the introduction. `firstRun` adds the choice between starting fresh and restoring a backup. */
export function showOnboarding(firstRun = false) {
  localStorage.setItem(KEY_SEEN, '1');
  const all = steps();
  let i = 0;
  let goTo: string | null = null;

  const dots = h('div', { class: 'onb-dots', 'aria-hidden': 'true' }, all.map(() => h('span')));
  const content = h('div', { class: 'onb-content', 'aria-live': 'polite' });
  const actions = h('div', { class: 'onb-actions' });
  const body = h('div', { class: 'onb' }, dots, content, actions);

  const finish = (hash: string | null) => { goTo = hash; close(); };
  const render = () => {
    const step = all[i];
    const last = i === all.length - 1;
    [...dots.children].forEach((d, n) => d.classList.toggle('on', n === i));
    fill(content, h('p', { class: 'onb-count muted' }, `${i + 1} von ${all.length}`), h('h2', null, step.title), step.body());
    fill(actions,
      i > 0
        ? h('button', { class: 'btn btn-quiet', onclick: () => { i--; render(); } }, 'Zurück')
        : h('button', { class: 'btn btn-quiet', onclick: () => finish(null) }, 'Überspringen'),
      h('span', { class: 'onb-spacer' }),
      last && firstRun ? h('button', { class: 'btn', onclick: () => finish('#/einstellungen') }, 'Backup einspielen') : null,
      last
        ? h('button', { class: 'btn btn-primary', onclick: () => finish(firstRun ? '#/schrank/neu' : null) }, firstRun ? 'Erste Teile hinzufügen' : 'Fertig')
        : h('button', { class: 'btn btn-primary', onclick: () => { i++; render(); } }, 'Weiter'),
    );
    (actions.lastElementChild as HTMLElement).focus();
  };

  const close = modal(body, { onClose: () => { if (goTo) location.hash = goTo; } });
  body.closest('dialog')!.classList.add('modal-onb');
  body.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === 'ArrowRight' && i < all.length - 1) { i++; render(); }
    if (e.key === 'ArrowLeft' && i > 0) { i--; render(); }
  });
  render();
}

/** On the very first start (returns true if shown) with an empty app, show the introduction once. */
export async function maybeShowOnboarding(): Promise<boolean> {
  if (localStorage.getItem(KEY_SEEN)) return false;
  const hasData = (await db.items.count()) + (await db.outfits.count()) > 0;
  if (hasData) { localStorage.setItem(KEY_SEEN, '1'); return false; }
  showOnboarding(true);
  return true;
}
