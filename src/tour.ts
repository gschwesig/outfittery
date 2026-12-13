import { h, fill } from './ui';

type Content = (HTMLElement | string | null)[];

export interface TourStep {
  title: string;
  body: () => Content;
  /** Page to open before showing the step, e.g. '#/einstellungen'. */
  route?: string;
  /** Element to point at. The first selector that matches a visible element wins; without a match the card is centred. */
  target?: string | string[];
  /** Replaces the "Weiter"/"Fertig" button on this step. `end(hash)` closes the tour and opens that page (null: stay). */
  actions?: (end: (hash?: string | null) => void) => HTMLElement[];
  /** Small line above the title, e.g. "Neu in 1.4.0". Defaults to "2 von 9". */
  eyebrow?: string;
}

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

const find = (s: string) => [...document.querySelectorAll(s)].find(visible) ?? null;

/**
 * Waits for the first selector to match a visible element (the page may still be rendering).
 * The others are fallbacks, used only if the first never shows up.
 */
function waitFor(selectors: string[], timeout = 2000): Promise<Element | null> {
  const [first, ...rest] = selectors;
  const started = performance.now();
  return new Promise((resolve) => {
    const tick = () => {
      const el = find(first);
      if (el) return resolve(el);
      if (performance.now() - started > timeout) {
        for (const s of rest) { const f = find(s); if (f) return resolve(f); }
        return resolve(null);
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
}

const GAP = 14; // between highlighted element and card
const EDGE = 12; // min distance to the window edge
const PAD = 6; // highlight padding around the element

/**
 * A guided tour: dims the app, highlights the element a step talks about and explains it in a card next to it.
 * The tour leads back to the page it started on unless a step's action says otherwise.
 */
export function runTour(steps: TourStep[], opts: { onEnd?: () => void } = {}) {
  if (!steps.length) return;
  document.querySelector('.tour')?.remove();
  const startHash = location.hash || '#/schrank';
  let i = 0;
  let token = 0;
  let target: Element | null = null;
  let ended = false;

  const spot = h('div', { class: 'tour-spot', 'aria-hidden': 'true' });
  const card = h('div', { class: 'tour-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-title' });
  const root = h('div', { class: 'tour' }, spot, card);
  document.body.append(root);

  const place = () => {
    if (ended) return;
    if (!target || !target.isConnected) {
      root.classList.add('tour-center');
      card.style.left = card.style.top = '';
      return;
    }
    root.classList.remove('tour-center');
    const r = target.getBoundingClientRect();
    Object.assign(spot.style, {
      left: `${r.left - PAD}px`, top: `${r.top - PAD}px`,
      width: `${r.width + PAD * 2}px`, height: `${r.height + PAD * 2}px`,
    });
    const vw = innerWidth;
    const vh = innerHeight;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const clampX = (x: number) => Math.max(EDGE, Math.min(x, vw - cw - EDGE));
    const clampY = (y: number) => Math.max(EDGE, Math.min(y, vh - ch - EDGE));
    const cx = clampX(r.left + r.width / 2 - cw / 2);
    const cy = clampY(r.top + r.height / 2 - ch / 2);
    // Try right, below, above, left: the first side with room wins.
    const sides: [boolean, number, number][] = [
      [r.right + PAD + GAP + cw + EDGE <= vw && r.width < vw / 3, r.right + PAD + GAP, cy],
      [r.bottom + PAD + GAP + ch + EDGE <= vh, cx, r.bottom + PAD + GAP],
      [r.top - PAD - GAP - ch - EDGE >= 0, cx, r.top - PAD - GAP - ch],
      [r.left - PAD - GAP - cw - EDGE >= 0, r.left - PAD - GAP - cw, cy],
    ];
    const [, x, y] = sides.find(([fits]) => fits) ?? [true, cx, clampY(vh - ch - EDGE)];
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
  };

  const end = (hash?: string | null) => {
    if (ended) return;
    ended = true;
    removeEventListener('resize', place);
    removeEventListener('scroll', place, true);
    document.removeEventListener('keydown', onKey, true);
    root.remove();
    const go = hash === undefined ? startHash : hash;
    if (go && location.hash !== go) location.hash = go;
    opts.onEnd?.();
  };

  const show = async (n: number) => {
    i = n;
    const my = ++token;
    const step = steps[i];
    root.classList.add('tour-busy');
    if (step.route && location.hash !== step.route) location.hash = step.route;
    const found = step.target ? await waitFor(Array.isArray(step.target) ? step.target : [step.target]) : null;
    if (my !== token || ended) return;
    target = found;
    target?.scrollIntoView({ block: 'center', inline: 'nearest' });

    const last = i === steps.length - 1;
    const primary = (label: string, onclick: () => void) => h('button', { class: 'btn btn-primary', onclick }, label);
    fill(card,
      h('p', { class: 'tour-eyebrow' }, step.eyebrow ?? (steps.length > 1 ? `${i + 1} von ${steps.length}` : null)),
      h('h2', { id: 'tour-title' }, step.title),
      h('div', { class: 'tour-body' }, step.body()),
      h('div', { class: 'tour-actions' },
        i > 0
          ? h('button', { class: 'btn btn-quiet', onclick: () => show(i - 1) }, 'Zurück')
          : steps.length > 1 ? h('button', { class: 'btn btn-quiet', onclick: () => end() }, 'Überspringen') : null,
        h('span', { class: 'tour-spacer' }),
        step.actions ? step.actions(end) : last ? primary('Fertig', () => end()) : primary('Weiter', () => show(i + 1)),
      ),
    );
    place();
    root.classList.remove('tour-busy');
    (card.querySelector('.tour-actions .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  };

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); end(); }
    else if (e.key === 'ArrowRight' && i < steps.length - 1 && !steps[i].actions) show(i + 1);
    else if (e.key === 'ArrowLeft' && i > 0) show(i - 1);
    else if (e.key === 'Tab') {
      // Keep keyboard focus inside the card.
      const f = [...card.querySelectorAll<HTMLElement>('button, a[href]')];
      if (!f.length) return;
      const at = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && at <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && at === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }

  addEventListener('resize', place);
  addEventListener('scroll', place, true);
  document.addEventListener('keydown', onKey, true);
  show(0);
}
