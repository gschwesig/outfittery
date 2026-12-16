import { h, svg, icons, toast } from './ui';

/**
 * Images and links from the clipboard. On the Mac ⌘V works anywhere on the page; on the iPhone there's no
 * keyboard shortcut, so a button reads the clipboard (Safari then shows its small "Einfügen" bubble).
 * Subjects copied in the Photos app ("Motiv kopieren") arrive as PNG with a transparent background, so they
 * skip the cut-out like any other sticker.
 */

export interface Pasted { files: File[]; text: string }

export const looksLikeUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
const asFile = (b: Blob) =>
  b instanceof File && b.name ? b : new File([b], `eingefuegt-${stamp()}.${b.type.split('/')[1] || 'png'}`, { type: b.type });

/** PNG first: it keeps the transparency of copied subjects. */
const pickImageType = (types: readonly string[]) =>
  types.find((t) => t === 'image/png') ?? types.find((t) => t.startsWith('image/'));

/**
 * Handle ⌘V on the page. Text pasted into a form field stays there; only images, and text pasted outside a
 * field, go to `handle`. Returns a function that stops listening.
 */
export function onPaste(handle: (p: Pasted) => void): () => void {
  const listener = (e: ClipboardEvent) => {
    const data = e.clipboardData;
    if (!data) return;
    const files = [...data.files].filter((f) => f.type.startsWith('image/')).map(asFile);
    const inField = (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable]');
    if (!files.length && inField) return;
    const text = data.getData('text/uri-list') || data.getData('text/plain');
    if (!files.length && !text) return;
    e.preventDefault();
    handle({ files, text: text.trim() });
  };
  document.addEventListener('paste', listener);
  return () => document.removeEventListener('paste', listener);
}

/** Read the clipboard after a tap. Must be called right in the click handler, or Safari refuses. */
export async function readClipboard(): Promise<Pasted> {
  const files: File[] = [];
  let text = '';
  if (navigator.clipboard?.read) {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const type = pickImageType(item.types);
      if (type) files.push(asFile(await item.getType(type)));
      else if (!text && item.types.includes('text/plain')) text = await (await item.getType('text/plain')).text();
    }
  } else if (navigator.clipboard?.readText) {
    text = await navigator.clipboard.readText();
  }
  return { files, text: text.trim() };
}

/** A big "Einfügen" button for the touch layout. */
export function pasteButton(handle: (p: Pasted) => void, hint = 'Kopiertes Bild, z. B. ein Motiv aus Fotos') {
  return h('button', { class: 'big-btn', 'data-tour': 'paste', onclick: () => pasteFromClipboard(handle) },
    svg(icons.paste, 'icon icon-lg'), h('strong', null, 'Einfügen'), h('span', null, hint));
}

export async function pasteFromClipboard(handle: (p: Pasted) => void) {
  try {
    const p = await readClipboard();
    if (!p.files.length && !p.text) { toast('In der Zwischenablage ist kein Bild.', 'error'); return; }
    handle(p);
  } catch (err) {
    console.warn('[einfügen]', err);
    toast('Die Zwischenablage ließ sich nicht lesen.', 'error');
  }
}
