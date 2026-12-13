import { db } from './db';
import { h, svg, isIOS, isTouch } from './ui';
import { runTour, type TourStep } from './tour';

const KEY_SEEN = 'outfittery.onboarded';

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isSafari = () => /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS/.test(navigator.userAgent);

/** "Tippe" on phones, "Klicke" with a mouse. */
const tap = () => (isTouch() ? 'Tippe' : 'Klicke');
const nav = (id: string) => `.nav-link[href="#/${id}"]`;
const p = (text: string, cls?: string) => h('p', cls ? { class: cls } : null, text);
const shareIcon = () => h('span', { class: 'tour-glyph', 'aria-label': 'Teilen-Symbol' },
  svg('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/>'));

function installStep(): TourStep {
  if (isIOS()) {
    return {
      title: 'Auf den Home-Bildschirm legen',
      body: () => [
        h('p', null, 'Tippe in Safari auf das Teilen-Symbol ', shareIcon(), ' – je nach Ansicht unten in der Leiste oder im Menü „•••“. Dann wähle „Zum Home-Bildschirm“.'),
        p('Ab dann startet Outfittery wie eine richtige App, im Vollbild und auch offline.'),
        p('Die App auf dem Home-Bildschirm hat ihre eigenen Daten. Fang am besten gleich dort an.', 'muted'),
      ],
    };
  }
  if (isSafari()) {
    return {
      title: 'Ins Dock legen',
      body: () => [
        p('Wähle oben in der Menüleiste „Ablage“ und dann „Zum Dock hinzufügen“.'),
        p('Ab dann startet Outfittery wie eine richtige App aus Dock und Launchpad, auch offline.'),
        p('Die App im Dock hat ihre eigenen Daten. Fang am besten gleich dort an.', 'muted'),
      ],
    };
  }
  return {
    title: 'Als App installieren',
    body: () => [p('Such im Menü deines Browsers nach „Installieren“ oder „App installieren“. Dann startet Outfittery in einem eigenen Fenster, auch offline.')],
  };
}

function steps(firstRun: boolean): TourStep[] {
  const list: TourStep[] = [
    {
      title: 'Willkommen bei Outfittery',
      body: () => [
        p('Dein Kleiderschrank, digital. Fotografiere deine Kleidung, stell Outfits zusammen und plane, was du wann trägst.', 'tour-lede'),
        p('Es gibt kein Konto und keine Cloud: Alles bleibt auf diesem Gerät. Ich zeig dir kurz, wo du was findest.'),
      ],
    },
    {
      title: 'Hier fängst du an',
      route: '#/schrank',
      target: ['.page-head a[href="#/schrank/neu"]', nav('schrank')],
      body: () => [
        p(`${tap()} auf „Teile hinzufügen“ und lade Fotos von Kleidung, Schuhen und Accessoires hoch, gern viele auf einmal.`),
        p('Der Hintergrund wird automatisch entfernt, direkt auf deinem Gerät.'),
      ],
    },
    {
      title: 'Outfits zusammenstellen',
      route: '#/outfits',
      target: ['.view-outfits .page-head .page-actions', nav('outfits')],
      body: () => [
        p('Mit „Neue Collage“ legst du Teile aus deinem Schrank frei zusammen.'),
        p('Mit „Outfit aus Foto“ lädst du ein Bild von dir im Outfit hoch und verknüpfst die Teile, die du trägst.'),
      ],
    },
    {
      title: 'Dress Me',
      target: nav('dress-me'),
      body: () => [p('Mischt Oberteile, Hosen und Schuhe, bis dir eine Kombination gefällt. Mit der Pinnadel hältst du eine Reihe fest.')],
    },
    {
      title: 'Planer',
      target: nav('planer'),
      body: () => [p('Leg für jeden Tag der Woche ein Outfit fest und hak ab, was du getragen hast. Trägst du in den Einstellungen deinen Ort ein, siehst du auch das Wetter.')],
    },
    {
      title: 'Reisen',
      target: nav('reisen'),
      body: () => [p('Plane Outfits für jeden Reisetag. Die Packliste entsteht daraus von selbst.')],
    },
    {
      title: 'Statistik',
      target: nav('statistik'),
      body: () => [p('Zeigt, was du oft trägst, was nie, und was dich jedes Tragen kostet.')],
    },
  ];
  if (!isStandalone()) list.push(installStep());
  list.push({
    title: 'Mach ab und zu ein Backup',
    route: '#/einstellungen',
    target: ['[data-tour="backup-actions"]', '[data-tour="backup"]', nav('einstellungen')],
    body: () => [
      p('Alles liegt nur auf diesem Gerät. Sichere es deshalb hier in den Einstellungen als Datei, am besten in iCloud Drive. Die App erinnert dich daran.'),
      p('iPhone und Mac haben getrennte Daten. Mit „Backup einspielen“ nimmst du deinen Schrank aufs andere Gerät mit.', 'muted'),
    ],
    actions: firstRun
      ? (end) => [
          h('button', { class: 'btn', onclick: () => end(null) }, 'Backup einspielen'),
          h('button', { class: 'btn btn-primary', onclick: () => end('#/schrank/neu') }, 'Erste Teile hinzufügen'),
        ]
      : undefined,
  });
  return list;
}

/** Shows the introduction as a guided tour. `firstRun` ends with the choice between starting fresh and restoring a backup. */
export function showOnboarding(firstRun = false) {
  localStorage.setItem(KEY_SEEN, '1');
  runTour(steps(firstRun));
}

/** On the very first start with an empty app, show the introduction once (returns true if shown). */
export async function maybeShowOnboarding(): Promise<boolean> {
  if (localStorage.getItem(KEY_SEEN)) return false;
  const hasData = (await db.items.count()) + (await db.outfits.count()) > 0;
  if (hasData) { localStorage.setItem(KEY_SEEN, '1'); return false; }
  showOnboarding(true);
  return true;
}
