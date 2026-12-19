import '@fontsource/pt-serif/latin-400.css';
import '@fontsource/pt-serif/latin-700.css';
import './landing.css';

const ua = navigator.userAgent;

/** Name of the social app whose built-in browser we are in, if any. Its storage is not kept and it can't add to the home screen. */
const inApp = (() => {
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook';
  if (/TikTok|musical_ly|BytedanceWebview|trill/i.test(ua)) return 'TikTok';
  if (/LinkedInApp/i.test(ua)) return 'LinkedIn';
  if (/Snapchat/i.test(ua)) return 'Snapchat';
  if (/Threads/i.test(ua)) return 'Threads';
  return undefined;
})();
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isMacSafari = /Macintosh/.test(ua) && navigator.maxTouchPoints <= 1 && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox|OPR/.test(ua);

// Chrome, Edge and Android offer a real install prompt. Keep it for our button.
interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let installPrompt: InstallPrompt | undefined;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e as InstallPrompt; });
addEventListener('appinstalled', () => { installPrompt = undefined; });

const sheet = document.getElementById('sheet') as HTMLDialogElement;
const shareIcon = '<svg class="inline-icon" viewBox="0 0 24 24" aria-label="Teilen-Symbol"><path d="M12 3v12M8 7l4-4 4 4M5 11v9h14v-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function openSheet(title: string, body: string) {
  sheet.querySelector('h2')!.textContent = title;
  sheet.querySelector('.sheet-body')!.innerHTML = body;
  sheet.showModal();
}
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

const steps = (...items: string[]) => `<ol class="steps">${items.map((i) => `<li>${i}</li>`).join('')}</ol>`;
const afterwards = '<p class="muted">Danach startest du schraenk vom Homebildschirm und landest direkt in deinem Schrank.</p>';

function inAppHelp() {
  openSheet(`Erst raus aus ${inApp}`, `
    <p>Im Browser von ${inApp} wird dein Schrank nicht dauerhaft gespeichert, und auf den Homebildschirm legen geht dort auch nicht.</p>
    ${steps('Tippe oben rechts auf <strong>•••</strong>.', `Wähle <strong>${isIOS ? 'In externem Browser öffnen' : 'Im Browser öffnen'}</strong>.`, 'Dort tippst du noch einmal auf „Auf den Homebildschirm“.')}
    <p class="muted">Klappt das nicht: <button type="button" class="link" data-copy>Link kopieren</button> und in ${isIOS ? 'Safari' : 'Chrome'} einfügen.</p>`);
}

async function install() {
  if (inApp) return inAppHelp();
  if (installPrompt) {
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    installPrompt = undefined;
    if (outcome === 'accepted') openSheet('Fertig', '<p>schraenk ist installiert. Du findest es bei deinen Apps und landest beim Öffnen direkt in deinem Schrank.</p>');
    return;
  }
  if (isIOS) {
    return openSheet('Auf den Homebildschirm', `
      ${steps(
        `Tippe auf <strong>Teilen</strong> ${shareIcon}. In neuerem Safari steckt es hinter <strong>•••</strong> neben der Adresse.`,
        'Scroll nach unten und tippe auf <strong>Zum Home-Bildschirm</strong>.',
        'Tippe oben rechts auf <strong>Hinzufügen</strong>.',
      )}
      ${afterwards}`);
  }
  if (isMacSafari) {
    return openSheet('Ins Dock legen', `
      ${steps('Wähle oben in der Menüleiste <strong>Ablage</strong>.', 'Klick auf <strong>Zum Dock hinzufügen</strong> und dann auf <strong>Hinzufügen</strong>.')}
      <p class="muted">Danach startet schraenk aus Dock und Launchpad in einem eigenen Fenster und landet direkt in deinem Schrank, auch offline.</p>`);
  }
  openSheet('Als App installieren', `
    <p>Such im Menü deines Browsers nach <strong>App installieren</strong>, <strong>Installieren</strong> oder <strong>Zum Startbildschirm</strong>.</p>
    <p class="muted">Firefox am Computer kann das nicht. Nimm dafür Safari, Chrome oder Edge, oder öffne schraenk einfach im Browser.</p>`);
}

async function copyLink(button: HTMLElement) {
  const url = location.origin + location.pathname;
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = 'Kopiert';
  } catch {
    button.textContent = url; // no clipboard access: show it, so it can be copied by hand
  }
}

const installLabel = isMacSafari ? 'Ins Dock legen' : isIOS || inApp ? 'Auf den Homebildschirm' : 'Als App installieren';
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-install]')) {
  b.textContent = installLabel;
  b.addEventListener('click', install);
}
document.addEventListener('click', (e) => {
  const copy = (e.target as HTMLElement).closest<HTMLElement>('[data-copy]');
  if (copy) copyLink(copy);
});

// Came here from the app (logo or Settings): the open buttons lead back to their closet.
let used = false;
try { used = !!localStorage.getItem('schraenk-used'); } catch { /* private mode */ }
if (used) for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-open]')) a.textContent = 'Zu deinem Schrank';

if (inApp) {
  const banner = document.getElementById('inapp')!;
  banner.querySelector('[data-app]')!.textContent = inApp;
  banner.hidden = false;
  // Opening the app here would keep the closet in storage the social app throws away: explain first.
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-open]')) {
    a.addEventListener('click', (e) => { e.preventDefault(); inAppHelp(); });
  }
}

// One service worker for page and app, so the app opens offline even when it was installed from here.
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js');

// People who asked for less motion get a still frame and controls instead of a looping video.
const video = document.querySelector('video')!;
if (matchMedia('(prefers-reduced-motion: reduce)').matches) { video.removeAttribute('autoplay'); video.pause(); video.controls = true; }
