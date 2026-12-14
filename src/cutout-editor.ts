import { h, svg, modal, isTouch } from './ui';
import { loadBitmap, autoCropBox, type Box } from './images';

/**
 * Touch up a cut-out by hand: erase leftover background or paint back parts the model removed.
 * Works on the original photo plus a mask, so nothing is lost while erasing and restoring.
 * Resolves with the new cut-out and where it sits in the original, or null if closed without saving.
 */
export async function editCutout(original: Blob, image: Blob, box: Box): Promise<{ image: Blob; box: Box } | null> {
  const [orig, cut] = await Promise.all([loadBitmap(original), loadBitmap(image)]);
  const W = 'naturalWidth' in orig ? orig.naturalWidth : orig.width;
  const H = 'naturalHeight' in orig ? orig.naturalHeight : orig.height;

  const canvas = (w: number, hgt: number) => Object.assign(document.createElement('canvas'), { width: w, height: hgt });

  // The mask: only its alpha counts. Starts as the current cut-out, placed where it came from.
  const mask = canvas(W, H);
  const mctx = mask.getContext('2d', { willReadFrequently: true })!;
  mctx.drawImage(cut, box[0], box[1], box[2], box[3]);

  // The result: original photo, cut by the mask. Updated only where the brush touched.
  const comp = canvas(W, H);
  const cctx = comp.getContext('2d')!;
  const composite = (x = 0, y = 0, w = W, hgt = H) => {
    x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y));
    w = Math.min(W - x, Math.ceil(w) + 1); hgt = Math.min(H - y, Math.ceil(hgt) + 1);
    if (w <= 0 || hgt <= 0) return;
    // destination-in clears everything outside what it draws, so confine it to the touched area.
    cctx.save();
    cctx.beginPath();
    cctx.rect(x, y, w, hgt);
    cctx.clip();
    cctx.clearRect(x, y, w, hgt);
    cctx.drawImage(orig, x, y, w, hgt, x, y, w, hgt);
    cctx.globalCompositeOperation = 'destination-in';
    cctx.drawImage(mask, x, y, w, hgt, x, y, w, hgt);
    cctx.restore();
  };
  composite();

  // --- View: fit scale, zoom and pan. screen = image * scale + offset (CSS pixels) ---
  const view = h('canvas', { class: 'cut-canvas', 'aria-label': 'Bild zum Nachbessern' });
  const vctx = view.getContext('2d')!;
  const stage = h('div', { class: 'cut-stage' }, view);
  let cw = 1, ch = 1, dpr = 1, fit = 1, zoom = 1, ox = 0, oy = 0;
  const scale = () => fit * zoom;

  const checker = (() => {
    const t = canvas(16, 16);
    const c = t.getContext('2d')!;
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#dfe2e6'; c.fillRect(0, 0, 8, 8); c.fillRect(8, 8, 8, 8);
    return vctx.createPattern(t, 'repeat')!;
  })();

  let mode: 'erase' | 'restore' = 'erase';
  let size = isTouch() ? 36 : 28; // brush diameter on screen
  let cursor: { x: number; y: number } | null = null;

  let queued = false;
  const render = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      vctx.clearRect(0, 0, cw, ch);
      const s = scale();
      vctx.save();
      vctx.translate(ox, oy);
      vctx.fillStyle = checker;
      vctx.fillRect(0, 0, W * s, H * s);
      vctx.scale(s, s);
      // The removed parts stay faintly visible, so you can see what to paint back.
      vctx.globalAlpha = mode === 'restore' ? 0.4 : 0.22;
      vctx.drawImage(orig, 0, 0, W, H);
      vctx.globalAlpha = 1;
      vctx.drawImage(comp, 0, 0);
      vctx.restore();
      if (cursor) {
        vctx.beginPath();
        vctx.arc(cursor.x, cursor.y, size / 2, 0, Math.PI * 2);
        vctx.lineWidth = 3; vctx.strokeStyle = 'rgba(28, 35, 51, 0.55)'; vctx.stroke();
        vctx.lineWidth = 1.5; vctx.strokeStyle = mode === 'erase' ? '#ffffff' : '#9fe0b6'; vctx.stroke();
      }
    });
  };

  const fitView = () => {
    fit = Math.min(cw / W, ch / H) * 0.94;
    zoom = 1;
    ox = (cw - W * fit) / 2;
    oy = (ch - H * fit) / 2;
    render();
  };

  const zoomAt = (factor: number, px: number, py: number) => {
    const next = Math.min(12, Math.max(0.5, zoom * factor));
    const ix = (px - ox) / scale(), iy = (py - oy) / scale();
    zoom = next;
    ox = px - ix * scale();
    oy = py - iy * scale();
    render();
  };

  let sized = false;
  new ResizeObserver(() => {
    const r = stage.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    dpr = window.devicePixelRatio || 1;
    const prev = { cw, ch };
    cw = r.width; ch = r.height;
    view.width = Math.round(cw * dpr);
    view.height = Math.round(ch * dpr);
    view.style.width = `${cw}px`;
    view.style.height = `${ch}px`;
    if (!sized) { sized = true; fitView(); return; }
    ox += (cw - prev.cw) / 2; oy += (ch - prev.ch) / 2;
    render();
  }).observe(stage);

  // --- Undo ---
  const undoStack: ImageData[] = [];
  const undoBtn = h('button', { class: 'icon-btn', 'aria-label': 'Rückgängig', title: 'Rückgängig', disabled: true, onclick: () => undo() },
    svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'));
  const snapshot = () => {
    undoStack.push(mctx.getImageData(0, 0, W, H));
    if (undoStack.length > 12) undoStack.shift();
    undoBtn.disabled = false;
  };
  const undo = () => {
    const d = undoStack.pop();
    if (!d) return;
    mctx.putImageData(d, 0, 0);
    composite();
    undoBtn.disabled = !undoStack.length;
    render();
  };

  // --- Painting ---
  const toImage = (p: { x: number; y: number }) => ({ x: (p.x - ox) / scale(), y: (p.y - oy) / scale() });
  const paint = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const r = size / 2 / scale();
    mctx.save();
    mctx.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over';
    mctx.fillStyle = mctx.strokeStyle = '#000';
    mctx.lineCap = 'round';
    mctx.lineJoin = 'round';
    mctx.lineWidth = r * 2;
    if (a.x === b.x && a.y === b.y) {
      mctx.beginPath();
      mctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      mctx.fill();
    } else {
      mctx.beginPath();
      mctx.moveTo(a.x, a.y);
      mctx.lineTo(b.x, b.y);
      mctx.stroke();
    }
    mctx.restore();
    composite(Math.min(a.x, b.x) - r - 1, Math.min(a.y, b.y) - r - 1, Math.abs(a.x - b.x) + 2 * r + 2, Math.abs(a.y - b.y) + 2 * r + 2);
  };

  const pts = new Map<number, { x: number; y: number }>();
  let stroke: { last: { x: number; y: number } } | null = null;
  let gesture: { d: number; mx: number; my: number; zoom: number; ox: number; oy: number } | null = null;
  const local = (e: PointerEvent) => {
    const r = view.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const startGesture = () => {
    const [a, b] = [...pts.values()];
    gesture = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, zoom, ox, oy };
  };

  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    view.setPointerCapture(e.pointerId);
    const p = local(e);
    pts.set(e.pointerId, p);
    if (pts.size === 1) {
      snapshot();
      const ip = toImage(p);
      stroke = { last: ip };
      paint(ip, ip);
      cursor = p;
    } else if (pts.size === 2) {
      // Second finger: this is a pinch, not painting. Take back the dot the first finger made.
      if (stroke) { stroke = null; undo(); }
      cursor = null;
      startGesture();
    }
    render();
  });
  view.addEventListener('pointermove', (e) => {
    const p = local(e);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
    if (gesture && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const g = gesture;
      zoom = Math.min(12, Math.max(0.5, g.zoom * (d / g.d)));
      const ix = (g.mx - g.ox) / (fit * g.zoom), iy = (g.my - g.oy) / (fit * g.zoom);
      ox = mx - ix * scale();
      oy = my - iy * scale();
    } else if (stroke && pts.has(e.pointerId)) {
      const ip = toImage(p);
      paint(stroke.last, ip);
      stroke.last = ip;
      cursor = p;
    } else if (e.pointerType === 'mouse') {
      cursor = p;
    }
    render();
  });
  const lift = (e: PointerEvent) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) gesture = null;
    if (pts.size === 0) stroke = null;
    if (e.pointerType !== 'mouse') cursor = null;
    render();
  };
  view.addEventListener('pointerup', lift);
  view.addEventListener('pointercancel', lift);
  view.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pts.size) { cursor = null; render(); } });
  view.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = { x: e.offsetX, y: e.offsetY };
    if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), p.x, p.y);
    else { ox -= e.deltaX; oy -= e.deltaY; render(); }
  }, { passive: false });

  // --- Controls ---
  const modeBtns = {
    erase: h('button', { class: 'on', onclick: () => setMode('erase') }, 'Radieren'),
    restore: h('button', { onclick: () => setMode('restore') }, 'Zurückholen'),
  };
  const setMode = (m: typeof mode) => {
    mode = m;
    modeBtns.erase.classList.toggle('on', m === 'erase');
    modeBtns.restore.classList.toggle('on', m === 'restore');
    render();
  };
  const sizeInput = h('input', {
    type: 'range', min: '6', max: '90', step: '1', value: String(size), 'aria-label': 'Pinselgröße',
    oninput: () => { size = Number(sizeInput.value); cursor = { x: cw / 2, y: ch / 2 }; render(); },
    onchange: () => { cursor = null; render(); },
  });
  const zoomBtn = (label: string, icon: string, act: () => void) =>
    h('button', { class: 'icon-btn', 'aria-label': label, title: label, onclick: act }, svg(icon));

  return new Promise((resolve) => {
    let result: { image: Blob; box: Box } | null = null;
    const save = h('button', {
      class: 'btn btn-primary',
      onclick: async () => {
        save.disabled = true;
        save.textContent = 'Speichere …';
        const blob = await new Promise<Blob>((res, rej) => comp.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht erzeugt werden'))), 'image/png'));
        result = await autoCropBox(blob);
        close();
      },
    }, 'Übernehmen');

    const editor = h(
      'div',
      { class: 'cut-editor' },
      h('div', { class: 'cut-head' },
        h('h2', null, 'Nachbessern'),
        h('p', { class: 'muted' }, isTouch()
          ? 'Mit einem Finger malen. Mit zwei Fingern zoomen und verschieben.'
          : 'Mit der Maus malen. Zoomen mit Pinch auf dem Trackpad oder ⌘ + Mausrad, verschieben mit zwei Fingern.'),
      ),
      stage,
      h('div', { class: 'cut-tools' },
        h('div', { class: 'seg seg-lg', role: 'group', 'aria-label': 'Pinsel' }, modeBtns.erase, modeBtns.restore),
        h('label', { class: 'cut-size' }, h('span', { class: 'muted' }, 'Größe'), sizeInput),
        h('div', { class: 'cut-zoom' },
          undoBtn,
          zoomBtn('Verkleinern', '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/>', () => zoomAt(1 / 1.5, cw / 2, ch / 2)),
          zoomBtn('Vergrößern', '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6M11 8v6"/>', () => zoomAt(1.5, cw / 2, ch / 2)),
          zoomBtn('Ganzes Bild', '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', fitView),
        ),
      ),
      h('div', { class: 'row-end' },
        h('button', { class: 'btn', onclick: () => close() }, 'Abbrechen'),
        save,
      ),
    );
    editor.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    });
    const close = modal(editor, { wide: true, onClose: () => resolve(result) });
  });
}
