import '@fontsource/pt-serif/latin-400.css';
import '@fontsource/pt-serif/latin-700.css';
import '@fontsource/pt-serif/latin-400-italic.css';
import './styles.css';
import { h, svg, icons, isStandalone } from './ui';
import { closetView, wishlistView } from './views/closet';
import { addItemsView, addWishesView } from './views/add-items';
import { outfitsView } from './views/outfits';
import { photoOutfitView } from './views/photo-outfit';
import { canvasView } from './canvas/editor';
import { dressMeView } from './views/dress-me';
import { plannerView } from './views/planner';
import { tripsView, tripView } from './views/trips';
import { packingView } from './views/packing';
import { statsView } from './views/stats';
import { settingsView } from './views/settings';
import { backupDue, backupButton, snoozeBackup } from './backup';
import { db } from './db';
import { maybeShowOnboarding } from './onboarding';
import { maybeShowNews, markVersionSeen } from './news';
import { installImageHealing } from './heal';

export type View = (root: HTMLElement, params: Record<string, string>, query: URLSearchParams) => void | (() => void) | Promise<void | (() => void)>;

const routes: [RegExp, View, string][] = [
  [/^\/schrank$/, closetView, 'schrank'],
  [/^\/schrank\/neu$/, addItemsView, 'schrank'],
  [/^\/wunschliste$/, wishlistView, 'wunschliste'],
  [/^\/wunschliste\/neu$/, addWishesView, 'wunschliste'],
  [/^\/outfits$/, outfitsView, 'outfits'],
  [/^\/canvas(?:\/(?<id>\d+))?$/, canvasView, 'outfits'],
  [/^\/foto-outfit(?:\/(?<id>\d+))?$/, photoOutfitView, 'outfits'],
  [/^\/dress-me$/, dressMeView, 'dress-me'],
  [/^\/planer$/, plannerView, 'planer'],
  [/^\/reisen$/, tripsView, 'reisen'],
  [/^\/reise\/(?<id>\d+)$/, tripView, 'reisen'],
  [/^\/reise\/(?<id>\d+)\/packliste$/, packingView, 'reisen'],
  [/^\/statistik$/, statsView, 'statistik'],
  [/^\/einstellungen$/, settingsView, 'einstellungen'],
];

const nav = [
  { id: 'schrank', label: 'Schrank', icon: icons.closet },
  { id: 'wunschliste', label: 'Wunschliste', short: 'Wünsche', icon: icons.wish },
  { id: 'outfits', label: 'Outfits', icon: icons.outfits },
  { id: 'dress-me', label: 'Dress Me', icon: icons.shuffle },
  { id: 'planer', label: 'Planer', icon: icons.planner },
  { id: 'reisen', label: 'Reisen', icon: icons.trips },
  { id: 'statistik', label: 'Statistik', icon: icons.stats },
];

const app = document.getElementById('app')!;
const navLinks = new Map<string, HTMLAnchorElement>();
const link = (n: { id: string; label: string; short?: string; icon: string }) => {
  const label = n.short
    ? [h('span', { class: 'nav-long' }, n.label), h('span', { class: 'nav-short' }, n.short)]
    : h('span', null, n.label);
  const a = h('a', { href: `#/${n.id}`, class: 'nav-link', 'aria-label': n.label, title: n.label }, svg(n.icon), label);
  navLinks.set(n.id, a);
  return a;
};

const main = h('main', { id: 'main', tabindex: '-1' });
app.append(
  h(
    'nav',
    { class: 'sidebar', 'aria-label': 'Hauptnavigation' },
    // In a browser tab the logo leads back to the start page; the installed app has no use for it.
    isStandalone()
      ? h('a', { href: '#/schrank', class: 'brand' }, 'schraenk')
      : h('a', { href: '../?info', class: 'brand', title: 'Zur Startseite' }, 'schraenk'),
    h('div', { class: 'nav-list' }, nav.map(link)),
    h('div', { class: 'nav-foot' }, link({ id: 'einstellungen', label: 'Einstellungen', icon: icons.settings })),
  ),
  main,
);

let cleanup: void | (() => void);
let renderToken = 0;

async function render() {
  const raw = location.hash.slice(1) || '/schrank';
  const [path, qs] = raw.split('?');
  const query = new URLSearchParams(qs ?? '');
  const match = routes.find(([re]) => re.test(path));
  if (!match) {
    location.hash = '#/schrank';
    return;
  }
  const [re, view, section] = match;
  const params = (path.match(re)?.groups ?? {}) as Record<string, string>;
  for (const [id, a] of navLinks) a.toggleAttribute('aria-current', id === section);
  if (typeof cleanup === 'function') cleanup();
  cleanup = undefined;
  const token = ++renderToken;
  const root = h('div', { class: `view view-${section}` });
  main.replaceChildren(root);
  main.scrollTop = 0;
  const result = await view(root, params, query);
  if (token === renderToken) cleanup = result;
  else if (typeof result === 'function') result();
  if (token === renderToken && !/^\/(canvas|einstellungen)/.test(path)) await showBackupReminder(root);
}

/** A quiet banner at the top of the page when a backup is due. */
async function showBackupReminder(root: HTMLElement) {
  const due = backupDue();
  if (!due.due) return;
  if (!(await db.items.count()) && !(await db.outfits.count())) return;
  const banner = h('aside', { class: 'reminder', 'aria-label': 'Backup-Erinnerung' },
    h('div', { class: 'reminder-text' },
      h('strong', null, due.days ? `Dein letztes Backup ist ${due.days} Tage her.` : 'Du hast noch kein Backup gemacht.'),
      h('span', null, 'Deine Teile und Outfits liegen nur auf diesem Gerät. Sichere sie als Datei, am besten in iCloud Drive.'),
    ),
    h('div', { class: 'reminder-actions' },
      backupButton(() => banner.remove()),
      h('button', { class: 'btn btn-quiet', onclick: () => { snoozeBackup(3); banner.remove(); } }, 'Später'),
    ),
  );
  root.prepend(banner);
}

installImageHealing();
window.addEventListener('hashchange', render);
render()
  .then(maybeShowOnboarding)
  // New users get the introduction; everyone else sees what's new after a bigger update.
  .then((introduced) => (introduced ? markVersionSeen() : maybeShowNews()));

// The start page sends people who already use the app straight here.
try { localStorage.setItem('schraenk-used', '1'); } catch { /* private mode: they see the start page again */ }

// Ask the browser to keep our data even under storage pressure.
navigator.storage?.persist?.();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker
    .register('../sw.js', { scope: '../' })
    .then(() => navigator.serviceWorker.ready)
    .then(async () => {
      // Files loaded before the worker took over are not cached yet: add them now, so the app opens offline.
      const cache = await caches.open('schraenk-v2');
      const urls = [new URL('./', location.href).href, ...performance.getEntriesByType('resource').map((e) => e.name)]
        .filter((u) => u.startsWith(location.origin));
      await Promise.all(urls.map((u) => cache.match(u, { ignoreVary: true }).then((hit) => (hit ? undefined : cache.add(u).catch(() => undefined)))));
    });
}
