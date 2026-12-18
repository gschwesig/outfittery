import { h, svg, icons, toast } from './ui';

/**
 * Images and links from the clipboard. On the Mac ⌘V works anywhere on the page; on the iPhone there's no
 * keyboard shortcut, so a button reads the clipboard (Safari then shows its small "Einfügen" bubble).
 * Subjects copied in the Photos app ("Motiv kopieren") arrive as PNG with a transparent background, so they
 * skip the cut-out like any other sticker.
 *
 * An image copied from a web page ("Bild kopieren" in a shop) often arrives without the image itself: Safari
 * hands the page only HTML with an <img> and the image's address as text. Then the image is loaded from that
 * address (Safari usually provides a blob: URL we may read; otherwise the shop's server has to allow it).
 */

export interface Pasted { files: File[]; text: string }

/** What the clipboard holds before images behind addresses are loaded. */
interface Raw { files: File[]; html: string; text: string }

export const looksLikeUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

const IMAGE_PATH = /\.(png|jpe?g|webp|avif|gif|heic|tiff?)$/i;

/** A link straight to an image file, as opposed to a product page. */
export function looksLikeImageUrl(s: string) {
  if (!looksLikeUrl(s)) return false;
  try { return IMAGE_PATH.test(new URL(s.trim()).pathname); } catch { return false; }
}

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
const asFile = (b: Blob) =>
  b instanceof File && b.name ? b : new File([b], `eingefuegt-${stamp()}.${b.type.split('/')[1] || 'png'}`, { type: b.type });

/** PNG first: it keeps the transparency of copied subjects. */
const pickImageType = (types: readonly string[]) =>
  types.find((t) => t === 'image/png') ?? types.find((t) => t.startsWith('image/'));

/** Image addresses in pasted HTML, best first. Parsing in an inert document loads nothing. */
function imageSources(html: string): string[] {
  if (!html || !/<img/i.test(html)) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const ok = (s: string) => /^(https?:|blob:|data:image\/)/i.test(s);
  const out: string[] = [];
  for (const img of doc.images) {
    // The largest srcset candidate is usually sharper than src.
    const set = (img.getAttribute('srcset') ?? '').split(',').map((c) => c.trim().split(/\s+/)[0]).filter(Boolean);
    for (const s of [...set.reverse(), img.getAttribute('src') ?? '']) {
      const abs = s.startsWith('//') ? `https:${s}` : s;
      if (ok(abs) && !out.includes(abs)) out.push(abs);
    }
  }
  return out;
}

/** True if the pasted HTML is just an image (and not, say, a text passage that happens to contain one). */
function isOnlyImage(html: string) {
  if (!imageSources(html).length) return false;
  return !new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim();
}

/** Some servers send images as application/octet-stream; recognise the common formats by their first bytes. */
async function sniffImageType(b: Blob): Promise<string | null> {
  const x = new Uint8Array(await b.slice(0, 12).arrayBuffer());
  const s = String.fromCharCode(...x);
  if (x[0] === 0x89 && s.slice(1, 4) === 'PNG') return 'image/png';
  if (x[0] === 0xff && x[1] === 0xd8) return 'image/jpeg';
  if (s.startsWith('GIF8')) return 'image/gif';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'image/webp';
  if (s.slice(4, 12) === 'ftypavif') return 'image/avif';
  return null;
}

async function fetchImage(url: string): Promise<File | null> {
  try {
    const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) return null;
    let blob = await res.blob();
    if (!blob.type.startsWith('image/')) {
      const type = await sniffImageType(blob);
      if (!type) return null;
      blob = new Blob([blob], { type });
    }
    return asFile(blob);
  } catch (err) {
    console.warn('[einfügen] Bild ließ sich nicht laden', err);
    return null;
  }
}

/**
 * Turn what the clipboard holds into images and a link. Images that only came as an address are loaded; an
 * image address is never passed on as a shop link. Returns null (after telling the user) if there was an image
 * that couldn't be loaded.
 */
async function resolve(raw: Raw): Promise<Pasted | null> {
  let text = raw.text.trim();
  if (raw.files.length) return { files: raw.files, text: looksLikeImageUrl(text) ? '' : text };
  const sources = imageSources(raw.html);
  if (looksLikeImageUrl(text) && !sources.includes(text)) sources.push(text);
  if (!sources.length) return { files: [], text };
  // blob: and data: first: those Safari made for us and need no permission from the shop.
  sources.sort((a, b) => Number(/^https?:/i.test(a)) - Number(/^https?:/i.test(b)));
  for (const src of sources) {
    const file = await fetchImage(src);
    if (file) return { files: [file], text: sources.includes(text) ? '' : text };
  }
  toast('Der Shop gibt das Bild nicht heraus. Sichere es (Rechtsklick „Bild sichern unter …“ bzw. am iPhone „Zu Fotos hinzufügen“) und füge es dann über die Auswahl hinzu, oder mach ein Bildschirmfoto.', 'error');
  return null;
}

/**
 * Handle ⌘V on the page. Text pasted into a form field stays there; only images, and text pasted outside a
 * field, go to `handle`. Returns a function that stops listening.
 */
export function onPaste(handle: (p: Pasted) => void): () => void {
  const listener = (e: ClipboardEvent) => {
    const data = e.clipboardData;
    if (!data) return;
    // clipboardData is only readable during the event, so take everything now and load images afterwards.
    let files = [...data.files].filter((f) => f.type.startsWith('image/'));
    if (!files.length) {
      files = [...data.items]
        .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
        .map((i) => i.getAsFile())
        .filter((f): f is File => !!f);
    }
    files = files.map(asFile);
    const html = data.getData('text/html');
    const text = data.getData('text/uri-list').split(/\r?\n/).find((l) => l && !l.startsWith('#')) || data.getData('text/plain');
    const image = files.length > 0 || isOnlyImage(html) || looksLikeImageUrl(text);
    const inField = (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable]');
    if (!image && inField) return;
    if (!image && !text.trim()) return;
    e.preventDefault();
    resolve({ files, html, text }).then((p) => p && handle(p));
  };
  document.addEventListener('paste', listener);
  return () => document.removeEventListener('paste', listener);
}

/** Read the clipboard after a tap. Must be called right in the click handler, or Safari refuses. */
async function readRaw(): Promise<Raw> {
  const files: File[] = [];
  let html = '';
  let text = '';
  if (navigator.clipboard?.read) {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const type = pickImageType(item.types);
      if (type) { files.push(asFile(await item.getType(type))); continue; }
      if (!html && item.types.includes('text/html')) html = await (await item.getType('text/html')).text();
      for (const t of ['text/uri-list', 'text/plain']) {
        if (!text && item.types.includes(t)) text = await (await item.getType(t)).text();
      }
    }
  } else if (navigator.clipboard?.readText) {
    text = await navigator.clipboard.readText();
  }
  return { files, html, text: text.split(/\r?\n/).find((l) => l.trim() && !l.startsWith('#')) ?? '' };
}

/** A big "Einfügen" button for the touch layout. */
export function pasteButton(handle: (p: Pasted) => void, hint = 'Kopiertes Bild, z. B. ein Motiv aus Fotos') {
  return h('button', { class: 'big-btn', 'data-tour': 'paste', onclick: () => pasteFromClipboard(handle) },
    svg(icons.paste, 'icon icon-lg'), h('strong', null, 'Einfügen'), h('span', null, hint));
}

export async function pasteFromClipboard(handle: (p: Pasted) => void) {
  let raw: Raw;
  try {
    raw = await readRaw();
  } catch (err) {
    console.warn('[einfügen]', err);
    toast('Die Zwischenablage ließ sich nicht lesen.', 'error');
    return;
  }
  const p = await resolve(raw);
  if (!p) return;
  if (!p.files.length && !p.text) { toast('In der Zwischenablage ist kein Bild.', 'error'); return; }
  handle(p);
}
