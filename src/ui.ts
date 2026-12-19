type Child = Node | string | number | null | undefined | false | Child[];

const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'multiple', 'indeterminate']);

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      } else if (k === 'class') {
        el.className = String(v);
      } else if (k === 'style' && typeof v === 'object') {
        Object.assign(el.style, v);
      } else if (k === 'dataset' && typeof v === 'object') {
        Object.assign(el.dataset, v);
      } else if (PROPS.has(k)) {
        (el as any)[k] = v;
      } else {
        el.setAttribute(k, v === true ? '' : String(v));
      }
    }
  }
  append(el, children);
  return el;
}

function append(el: Node, children: Child[]) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function svg(markup: string, cls = 'icon'): SVGElement {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${markup}</svg>`;
  return t.content.firstElementChild as SVGElement;
}

// --- Object URLs for blobs, created once per blob ---
const urls = new WeakMap<Blob, string>();
export function blobUrl(b: Blob): string {
  let u = urls.get(b);
  if (!u) {
    u = URL.createObjectURL(b);
    urls.set(b, u);
  }
  return u;
}

/**
 * A link the user typed or a backup brought along, if it is a plain web address. Anything else
 * (javascript:, data: …) would run code or show foreign content when clicked, so it is dropped.
 */
export function safeLink(s: string | undefined): string | undefined {
  const t = s?.trim();
  if (!t) return undefined;
  try {
    // "zalando.de/…" without a scheme: assume https
    const u = new URL(/^[\w-]+(\.[\w-]+)+(\/|$)/.test(t) ? `https://${t}` : t);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}

// --- Toasts ---
export function toast(message: string, kind: 'ok' | 'error' = 'ok') {
  let host = document.getElementById('toasts');
  if (!host) {
    host = h('div', { id: 'toasts', 'aria-live': 'polite' });
    document.body.append(host);
  }
  const t = h('div', { class: `toast toast-${kind}` }, message);
  host.append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3000);
}

// --- Modal ---
export function modal(content: HTMLElement, opts: { wide?: boolean; onClose?: () => void } = {}) {
  const dialog = h('dialog', { class: `modal${opts.wide ? ' modal-wide' : ''}` });
  const close = () => {
    dialog.close();
  };
  dialog.addEventListener('close', () => {
    dialog.remove();
    opts.onClose?.();
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  dialog.append(
    h('button', { class: 'modal-close icon-btn', 'aria-label': 'Schließen', onclick: close }, svg('<path d="M6 6l12 12M18 6L6 18"/>')),
    content,
  );
  document.body.append(dialog);
  dialog.showModal();
  return close;
}

export function confirmDialog(title: string, text: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    let result = false;
    const body = h(
      'div',
      { class: 'confirm' },
      h('h2', null, title),
      h('p', null, text),
      h(
        'div',
        { class: 'row-end' },
        h('button', { class: 'btn', onclick: () => closeFn() }, 'Abbrechen'),
        h('button', { class: 'btn btn-danger', onclick: () => { result = true; closeFn(); } }, action),
      ),
    );
    const closeFn = modal(body, { onClose: () => resolve(result) });
  });
}

// --- Dates ---
export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export const today = () => isoDate(new Date());
export function fmtDate(s: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  return parseIso(s).toLocaleDateString('de-DE', opts);
}
export function fmtMoney(n: number) {
  return n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: n % 1 ? 2 : 0 });
}

export function parseTags(s: string): string[] {
  return [...new Set(s.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))];
}

export function chips<T extends string>(
  options: { id: T; label: string }[],
  active: T,
  onPick: (id: T) => void,
): HTMLElement {
  const wrap = h('div', { class: 'chips', role: 'group' });
  for (const o of options) {
    wrap.append(
      h(
        'button',
        {
          class: `chip${o.id === active ? ' on' : ''}`,
          'aria-pressed': String(o.id === active),
          onclick: () => onPick(o.id),
        },
        o.label,
      ),
    );
  }
  return wrap;
}

export function emptyState(title: string, text: string, action?: HTMLElement) {
  return h('div', { class: 'empty' }, h('h3', null, title), h('p', null, text), action ?? null);
}

/** Started as an installed app (home screen, Dock), not in a browser tab. */
export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const icons = {
  closet: '<path d="M12 4a2 2 0 1 1 2 2c-1 0-2 .6-2 1.6V8"/><path d="M12 8 3.5 14.2A1 1 0 0 0 4.1 16H19.9a1 1 0 0 0 .6-1.8z"/>',
  outfits: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 8h6M8 12h8M10 16h4"/>',
  shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/>',
  planner: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
  trips: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M9 11v5M15 11v5"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  flip: '<path d="M12 3v18"/><path d="M8 7 3 12l5 5V7zM16 7l5 5-5 5V7z"/>',
  pin: '<path d="M9 4h6l-1 5 3 3v2H7v-2l3-3z"/><path d="M12 14v6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  paste: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>',
  wish: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  rotateLeft: '<path d="M4 4v6h6"/><path d="M4.6 10A8 8 0 1 1 6 16.5"/>',
  rotateRight: '<path d="M20 4v6h-6"/><path d="M19.4 10A8 8 0 1 0 18 16.5"/>',
};

/** Two buttons that turn a picture by 90°. Both stay disabled while a turn runs, so quick taps don't overlap. */
export function rotateButtons(onRotate: (turns: 1 | -1) => Promise<void>) {
  const run = async (turns: 1 | -1) => {
    left.disabled = right.disabled = true;
    try {
      await onRotate(turns);
    } catch (err) {
      console.error(err);
      toast('Das Drehen hat nicht geklappt.', 'error');
    } finally {
      left.disabled = right.disabled = false;
    }
  };
  const left: HTMLButtonElement = h('button', { class: 'icon-btn', 'aria-label': '90° nach links drehen', title: '90° nach links drehen', onclick: () => run(-1) }, svg(icons.rotateLeft));
  const right: HTMLButtonElement = h('button', { class: 'icon-btn', 'aria-label': '90° nach rechts drehen', title: '90° nach rechts drehen', onclick: () => run(1) }, svg(icons.rotateRight));
  return h('div', { class: 'rotate-btns', role: 'group', 'aria-label': 'Drehen', 'data-tour': 'rotate' }, left, right);
}

/** Replace an element's children; null/false entries are skipped. */
export function fill(el: Element, ...children: Child[]) {
  el.replaceChildren();
  append(el, children);
}

/** True on phones and tablets (finger instead of mouse). */
export const isTouch = () => matchMedia('(pointer: coarse)').matches;

/** True on iPhone / iPad (also iPadOS, which reports itself as a Mac). */
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
