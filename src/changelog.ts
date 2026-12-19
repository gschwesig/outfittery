/**
 * Change log, newest first. The first entry must match the version in package.json (the build checks this).
 *
 * Versions follow SemVer:
 * - MAJOR (2.0.0): something works fundamentally differently, e.g. a backup format older versions can't read.
 * - MINOR (1.4.0): new features. Set `announce: true` so users see the news once after the update.
 * - PATCH (1.3.1): fixes and small polish. Leave `announce` off; it only shows up in Settings → Neuigkeiten.
 *
 * A change can say where it lives in the app (`route` + `target`, a CSS selector). After the update the news then
 * open that page and point at the element. Put a `data-tour="…"` attribute on new elements to give them a stable target.
 */
export interface Change {
  text: string;
  route?: string;
  target?: string | string[];
}

export interface Release {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  changes: (string | Change)[];
  announce?: boolean;
}

export const changeText = (c: string | Change) => (typeof c === 'string' ? c : c.text);

const INTRO = { route: '#/einstellungen', target: '[data-tour="intro"]' };
const ABOUT = { route: '#/einstellungen', target: '[data-tour="about"]' };

export const RELEASES: Release[] = [
  {
    version: '1.10.1',
    date: '2026-12-19',
    title: 'Zurück zur Startseite',
    changes: [
      'Im Browser führt ein Klick auf „schraenk“ oben links zur Startseite. Auf dem Handy erreichst du sie über Einstellungen → Über schraenk → Startseite. Von dort bringt dich „Zu deinem Schrank“ zurück.',
    ],
  },
  {
    version: '1.10.0',
    date: '2026-12-18',
    title: 'Eine Startseite für schraenk',
    announce: true,
    changes: [
      { text: 'schraenk.com hat jetzt eine Startseite, die zeigt, was die App kann. Schick den Link gern weiter. Du selbst landest wie gewohnt direkt in deinem Schrank, die Startseite findest du unter „Über schraenk“.', route: '#/einstellungen', target: '[data-tour="about"] a[href="../?info"]' },
    ],
  },
  {
    version: '1.9.2',
    date: '2026-12-18',
    title: 'schraenk ist Open Source',
    changes: [
      { text: 'schraenk ist jetzt freie Software unter der GNU AGPL 3.0. Unter „Über schraenk“ findest du den Quellcode und die Lizenzen der Bibliotheken und Modelle, die die App nutzt.', ...ABOUT },
    ],
  },
  {
    version: '1.9.1',
    date: '2026-12-18',
    title: 'Neues App-Icon',
    changes: [
      'Das App-Icon zeigt jetzt ein S, das in einen Kleiderbügel übergeht. Auf dem Homescreen erscheint es, wenn du die App entfernst und neu hinzufügst.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-12-18',
    title: 'Aus Outfittery wird schraenk',
    announce: true,
    changes: [
      'Die App heißt jetzt schraenk und wohnt unter schraenk.com. Deine Daten bleiben weiter nur auf deinem Gerät.',
      { text: 'Hast du noch ein Backup aus der Outfittery-Zeit? Das kannst du hier ganz normal einspielen.', route: '#/einstellungen', target: '[data-tour="backup-actions"]' },
    ],
  },
  {
    version: '1.8.2',
    date: '2026-12-18',
    title: 'Bilder aus Shops einfügen',
    changes: [
      'Ein im Onlineshop kopiertes Bild („Bild kopieren“) lässt sich jetzt in Schrank und Wunschliste einfügen. Bisher kam in Safari nur die Adresse des Bildes an, und in der Wunschliste landete sie fälschlich als Shop-Link.',
    ],
  },
  {
    version: '1.8.1',
    date: '2026-12-18',
    title: 'Outfit-Vorschauen bleiben aktuell',
    changes: [
      'Drehst du ein Teil oder besserst es nach, zeigen deine Outfits es jetzt sofort neu, auch in der Outfit-Liste und im Planer. Bisher blieb dort das alte Bild, bis du das Outfit noch einmal gespeichert hast.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-17',
    title: 'Teile drehen',
    announce: true,
    changes: [
      { text: 'Liegt ein Teil nach dem Fotografieren quer oder auf dem Kopf, drehe es mit den Pfeilen um 90°, gleich beim Hinzufügen. Danach erkennt die App das Teil neu; was du selbst geändert hast, bleibt.', route: '#/schrank/neu', target: ['[data-tour="rotate"]', '.touch-pick', '.dropzone'] },
      { text: 'Auch Teile, die schon im Schrank sind, lassen sich drehen: Teil antippen, dann die Pfeile unter dem Bild. In deinen Outfits behält das Teil seinen Platz.', route: '#/schrank', target: ['.closet-card', '.closet-grid'] },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-16',
    title: 'Die App erkennt deine Teile',
    announce: true,
    changes: [
      { text: 'Beim Hinzufügen erkennt die App jetzt, was du fotografiert hast, und schlägt Kategorie, Farbe und einen Namen vor, zum Beispiel „Blaue Bluse“. Liegt sie daneben, tippe auf eine der Alternativen oder ändere die Felder einfach.', route: '#/schrank/neu', target: ['.touch-pick', '.dropzone'] },
      { text: 'Die Erkennung läuft auf deinem Gerät, deine Fotos bleiben bei dir. Beim ersten Mal lädt sie einmalig ein Modell (etwa 60 MB). Abschalten kannst du sie hier.', route: '#/einstellungen', target: '[data-tour="recognize"]' },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-16',
    title: 'Wunschliste und Einfügen',
    announce: true,
    changes: [
      { text: 'Neu: die Wunschliste. Sammle hier Teile, die du dir kaufen möchtest, mit Link zum Shop. Hast du eins gekauft, tippe im Teil auf „Gekauft“, dann wandert es in deinen Schrank.', route: '#/wunschliste', target: '.nav-link[href="#/wunschliste"]' },
      { text: 'In Dress Me und im Outfit-Editor kannst du die Wunschliste dazunehmen und so ausprobieren, womit du ein neues Teil kombinieren würdest.', route: '#/dress-me', target: ['[data-tour="dm-wishes"]', '.dm-controls'] },
      { text: 'Bilder lassen sich jetzt einfügen: am Mac mit ⌘V, am iPhone über „Einfügen“. Ein Motiv, das du in Fotos lange gedrückt und kopiert hast, wird direkt übernommen.', route: '#/schrank/neu', target: ['[data-tour="paste"]', '.touch-pick', '.dropzone'] },
    ],
  },
  {
    version: '1.5.1',
    date: '2026-12-16',
    title: 'Bilder reparieren sich selbst',
    changes: [
      'Hat Safari nach dem Zuklappen des Macs Bilder verloren, lädt die App sie jetzt von selbst neu, ohne dass du die Seite neu laden musst.',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-14',
    title: 'Besser freistellen und nachbessern',
    announce: true,
    changes: [
      { text: 'Auch auf dem iPhone stellt jetzt das genauere Modell frei. Es lässt weniger vom Hintergrund stehen und schneidet seltener Teile der Kleidung ab. Beim ersten Mal wird es einmalig neu geladen.', route: '#/schrank/neu', target: ['.touch-pick', '.dropzone'] },
      { text: 'Ist trotzdem etwas falsch, tippe unter dem Bild auf „Nachbessern“: Mit dem Pinsel radierst du Reste weg oder holst fehlende Stellen zurück. Das geht beim Hinzufügen und später in jedem Teil im Schrank.', route: '#/schrank', target: ['.closet-card', '.closet-grid'] },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-13',
    title: 'Die Einführung zeigt dir den Weg',
    announce: true,
    changes: [
      'Die Einführung zeigt jetzt direkt in der App, wo du was findest, statt es nur zu beschreiben.',
      'Auch die Neuigkeiten nach einem Update führen dich dorthin, wo das Neue zu finden ist – so wie jetzt.',
      { text: 'Hier startest du die Einführung jederzeit neu.', ...INTRO },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-13',
    title: 'Einführung und Neuigkeiten',
    announce: true,
    changes: [
      { text: 'Beim ersten Start erklärt eine kurze Einführung, wie schraenk funktioniert. Du findest sie jederzeit hier in den Einstellungen.', ...INTRO },
      'Nach größeren Updates zeigt dir die App einmal, was neu ist.',
      { text: 'Hier siehst du die Versionsnummer und unter „Neuigkeiten“ alle bisherigen Änderungen.', ...ABOUT },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-13',
    title: 'Backups zusammenführen',
    changes: [
      'Beim Einspielen eines Backups kannst du zusammenführen: Es kommt nur dazu, was noch fehlt, ohne Doppelte. So lassen sich iPhone und Mac abgleichen.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-13',
    title: 'Backup-Erinnerung',
    changes: [
      'Ist dein letztes Backup länger her, erinnert dich die App mit einem Hinweis oben auf der Seite.',
      'Neue Schrift: PT Serif.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-13',
    title: 'Erste Version',
    changes: ['Schrank, Outfits, Dress Me, Planer, Reisen, Statistik und Backup.'],
  },
];

/** Compares two versions like 1.10.0 and 1.9.2. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}
