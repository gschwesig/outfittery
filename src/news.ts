import { h, modal, fmtDate } from './ui';
import { RELEASES, compareVersions, type Release } from './changelog';

export const APP_VERSION = __APP_VERSION__;

const KEY_SEEN = 'outfittery.seenVersion';
/** The last version before versioning started: whoever used the app before has seen this one. */
const BEFORE_VERSIONING = '1.2.0';

const releaseBlock = (r: Release, withHead: boolean) =>
  h('section', { class: 'news-release' },
    withHead
      ? h('h3', null, r.title, ' ', h('span', { class: 'muted news-meta' }, `Version ${r.version} · ${fmtDate(r.date, { day: 'numeric', month: 'long', year: 'numeric' })}`))
      : null,
    h('ul', { class: 'news-list' }, r.changes.map((c) => h('li', null, c))),
  );

function newsDialog(title: string, releases: Release[], lede?: string, focusButton = true) {
  let close = () => {};
  const body = h('div', { class: 'confirm news' },
    h('h2', null, title),
    lede ? h('p', { class: 'muted' }, lede) : null,
    releases.map((r) => releaseBlock(r, releases.length > 1 || !lede)),
    h('div', { class: 'row-end' }, h('button', { class: 'btn btn-primary', autofocus: focusButton, onclick: () => close() }, 'Alles klar')),
  );
  close = modal(body);
}

/** The full change log, for the Settings page. */
export function showChangelog() {
  newsDialog('Neuigkeiten', RELEASES, undefined, false); // long list: start at the top
}

/** Marks the current version as seen, e.g. after a new user's introduction. */
export function markVersionSeen() {
  localStorage.setItem(KEY_SEEN, APP_VERSION);
}

/** After an update, show once what's new – but only if a release since the last visit is worth announcing. */
export function maybeShowNews() {
  const seen = localStorage.getItem(KEY_SEEN) ?? BEFORE_VERSIONING;
  markVersionSeen();
  const fresh = RELEASES.filter((r) => r.announce && compareVersions(r.version, seen) > 0 && compareVersions(r.version, APP_VERSION) <= 0);
  if (!fresh.length) return;
  if (fresh.length === 1) newsDialog(`Neu in Outfittery ${fresh[0].version}`, fresh, fresh[0].title);
  else newsDialog('Neu in Outfittery', fresh);
}
