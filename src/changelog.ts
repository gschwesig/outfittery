/**
 * Change log, newest first. The first entry must match the version in package.json (the build checks this).
 *
 * Versions follow SemVer:
 * - MAJOR (2.0.0): something works fundamentally differently, e.g. a backup format older versions can't read.
 * - MINOR (1.4.0): new features. Set `announce: true` so users see the news once after the update.
 * - PATCH (1.3.1): fixes and small polish. Leave `announce` off; it only shows up in Settings → Neuigkeiten.
 */
export interface Release {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  changes: string[];
  announce?: boolean;
}

export const RELEASES: Release[] = [
  {
    version: '1.3.0',
    date: '2026-12-13',
    title: 'Einführung und Neuigkeiten',
    announce: true,
    changes: [
      'Beim ersten Start erklärt eine kurze Einführung, wie Outfittery funktioniert. Du findest sie jederzeit in den Einstellungen.',
      'Nach größeren Updates zeigt dir die App einmal, was neu ist – so wie jetzt.',
      'In den Einstellungen siehst du die Versionsnummer und alle bisherigen Änderungen.',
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
