import { h, modal, fmtDate } from './ui';
import { RELEASES, compareVersions, changeText, type Release } from './changelog';
import { runTour, type TourStep } from './tour';

export const APP_VERSION = __APP_VERSION__;

const KEY_SEEN = 'outfittery.seenVersion';
/** The last version before versioning started: whoever used the app before has seen this one. */
const BEFORE_VERSIONING = '1.2.0';

const longDate = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

/** The full change log, for the Settings page. */
export function showChangelog() {
  let close = () => {};
  const body = h('div', { class: 'confirm news' },
    h('h2', null, 'Neuigkeiten'),
    RELEASES.map((r: Release) =>
      h('section', { class: 'news-release' },
        h('h3', null, r.title, ' ', h('span', { class: 'muted news-meta' }, `Version ${r.version} · ${longDate(r.date)}`)),
        h('ul', { class: 'news-list' }, r.changes.map((c) => h('li', null, changeText(c)))),
      )),
    // No autofocus: the list is long and should start at the top.
    h('div', { class: 'row-end' }, h('button', { class: 'btn btn-primary', onclick: () => close() }, 'Alles klar')),
  );
  close = modal(body);
}

/** Marks the current version as seen, e.g. after a new user's introduction. */
export function markVersionSeen() {
  localStorage.setItem(KEY_SEEN, APP_VERSION);
}

/**
 * After an update, show once what's new – but only if a release since the last visit is worth announcing.
 * Each change is a step; a change that names a place in the app opens it and points at it.
 */
export function maybeShowNews() {
  const seen = localStorage.getItem(KEY_SEEN) ?? BEFORE_VERSIONING;
  markVersionSeen();
  const fresh = RELEASES.filter((r) => r.announce && compareVersions(r.version, seen) > 0 && compareVersions(r.version, APP_VERSION) <= 0);
  if (!fresh.length) return;
  const steps: TourStep[] = fresh.flatMap((r) =>
    r.changes.map((c) => ({
      eyebrow: `Neu in Version ${r.version}`,
      title: r.title,
      body: () => [h('p', null, changeText(c))],
      ...(typeof c === 'string' ? {} : { route: c.route, target: c.target }),
    })),
  );
  const total = steps.length;
  if (total > 1) steps.forEach((s, n) => { s.eyebrow += ` · ${n + 1} von ${total}`; });
  runTour(steps);
}
