import Konva from 'konva';
import { db, CATEGORIES, type Item, type Outfit, type CanvasNode } from '../db';
import { h, fill, svg, icons, blobUrl, toast, chips, parseTags, emptyState, isTouch } from '../ui';

Konva.hitOnDragEnabled = true; // needed for two-finger gestures while dragging
import { sticker, wishBadge } from '../pickers';

const W = 600;
const H = 800;
const SNAP = 6;
const BACKGROUNDS = ['#FFFFFF', '#EEF0F2', '#F3E9E2', '#E4ECE4', '#E3E7F4', '#1C2333'];

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = blobUrl(blob);
  return img.decode().then(() => img);
}

export async function canvasView(root: HTMLElement, params: Record<string, string>, query: URLSearchParams) {
  const editId = params.id ? Number(params.id) : undefined;
  const existing = editId ? await db.outfits.get(editId) : undefined;
  const asCopy = query.get('kopie') === '1';
  const items = await db.items.orderBy('createdAt').reverse().toArray();
  const itemById = new Map(items.map((i) => [i.id!, i]));

  let bg = existing?.canvas?.bg ?? BACKGROUNDS[0];
  let dirty = false;

  // ---------- Layout ----------
  const nameInput = h('input', { class: 'title-input', value: existing ? existing.name + (asCopy ? ' (Kopie)' : '') : '', placeholder: 'Outfit benennen', 'aria-label': 'Name des Outfits' });
  const tagsInput = h('input', { value: existing?.tags.join(', ') ?? '', placeholder: 'Tags: büro, sommer', 'aria-label': 'Tags' });
  const stageHost = h('div', { class: 'stage-host' });
  const board = h('div', { class: 'board' }, stageHost);
  const tools = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Ausgewähltes Teil' });
  const drawer = h('div', { class: 'drawer' });

  const swatches = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Hintergrund' });
  const drawSwatches = () => {
    fill(swatches, 
      ...BACKGROUNDS.map((c) =>
        h('button', {
          class: `swatch${c === bg ? ' on' : ''}`, style: { background: c }, 'aria-label': `Hintergrund ${c}`,
          onclick: () => { bg = c; bgRect.fill(c); dirty = true; drawSwatches(); },
        }),
      ),
    );
  };

  root.append(
    h('header', { class: 'page-head canvas-head' },
      h('div', { class: 'canvas-title' }, h('a', { class: 'back', href: '#/outfits' }, svg(icons.left), 'Outfits'), nameInput),
      h('div', { class: 'page-actions' }, tagsInput, swatches, h('button', { class: 'btn btn-primary', onclick: () => save() }, 'Speichern')),
    ),
    h('div', { class: 'canvas-wrap' }, board, tools),
    drawer,
  );
  drawSwatches();

  // ---------- Konva ----------
  const stage = new Konva.Stage({ container: stageHost, width: W, height: H });
  const layer = new Konva.Layer();
  const guides = new Konva.Layer({ listening: false });
  stage.add(layer, guides);
  const bgRect = new Konva.Rect({ x: 0, y: 0, width: W, height: H, fill: bg, name: 'bg' });
  layer.add(bgRect);
  const tr = new Konva.Transformer({
    rotateEnabled: true,
    keepRatio: true,
    enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
    anchorSize: isTouch() ? 18 : 10,
    anchorCornerRadius: 5,
    anchorStroke: '#2E3FD1',
    borderStroke: '#2E3FD1',
    rotationSnaps: [0, 90, 180, 270],
    padding: 4,
  });
  layer.add(tr);

  const fit = () => {
    const box = board.getBoundingClientRect();
    const s = Math.max(0.2, Math.min((box.width - 24) / W, (box.height - 24) / H));
    stage.width(W * s);
    stage.height(H * s);
    stage.scale({ x: s, y: s });
  };
  const ro = new ResizeObserver(fit);
  ro.observe(board);

  const pieces = () => layer.getChildren((n) => n instanceof Konva.Image) as Konva.Image[];
  const selected = () => (tr.nodes()[0] as Konva.Image | undefined) ?? null;

  function select(node: Konva.Image | null) {
    tr.nodes(node ? [node] : []);
    if (node) tr.moveToTop();
    drawTools();
  }

  async function addPiece(item: Item, attrs?: Partial<CanvasNode>) {
    const img = await loadImage(item.image);
    const maxSide = 280;
    const s = Math.min(1, maxSide / Math.max(img.width, img.height));
    const width = attrs?.width ?? img.width * s;
    const height = attrs?.height ?? img.height * s;
    const node = new Konva.Image({
      image: img,
      width, height,
      offsetX: width / 2, offsetY: height / 2,
      x: attrs?.x ?? W / 2 + (Math.random() - 0.5) * 60,
      y: attrs?.y ?? H / 2 + (Math.random() - 0.5) * 60,
      scaleX: attrs?.scaleX ?? 1,
      scaleY: attrs?.scaleY ?? 1,
      rotation: attrs?.rotation ?? 0,
      draggable: true,
      shadowColor: '#1C2333', shadowBlur: 14, shadowOpacity: 0.14, shadowOffsetY: 6,
    });
    node.setAttr('itemId', item.id);
    node.on('mousedown touchstart', () => select(node));
    node.on('dragmove', () => snap(node));
    node.on('dragend transformend', () => { guides.destroyChildren(); dirty = true; });
    layer.add(node);
    tr.moveToTop();
    dirty = true;
    return node;
  }

  stage.on('mousedown touchstart', (e) => {
    if (e.target === stage || e.target === bgRect) select(null);
  });

  // ---------- Two-finger pinch (scale) and twist (rotate) ----------
  type Pinch = { node: Konva.Image; dist: number; angle: number; scaleX: number; scaleY: number; rotation: number };
  let pinch: Pinch | null = null;
  const geo = (t: TouchList) => {
    const dx = t[1].clientX - t[0].clientX;
    const dy = t[1].clientY - t[0].clientY;
    return { dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
  };
  stage.on('touchstart', (e) => {
    const t = e.evt.touches;
    if (t.length !== 2) return;
    const node = selected() ?? (e.target instanceof Konva.Image ? e.target : null);
    if (!node) return;
    node.stopDrag();
    select(node);
    const g = geo(t);
    pinch = { node, ...g, scaleX: node.scaleX(), scaleY: node.scaleY(), rotation: node.rotation() };
  });
  stage.on('touchmove', (e) => {
    const t = e.evt.touches;
    if (!pinch || t.length !== 2) return;
    e.evt.preventDefault();
    const g = geo(t);
    const k = Math.max(0.1, g.dist / pinch.dist);
    pinch.node.scaleX(pinch.scaleX * k);
    pinch.node.scaleY(pinch.scaleY * k);
    pinch.node.rotation(pinch.rotation + ((g.angle - pinch.angle) * 180) / Math.PI);
    tr.forceUpdate();
    layer.batchDraw();
  });
  stage.on('touchend touchcancel', () => {
    if (pinch) { pinch = null; dirty = true; }
  });

  // ---------- Snapping guides ----------
  function snap(node: Konva.Image) {
    guides.destroyChildren();
    const box = node.getClientRect({ relativeTo: layer });
    const edges = (b: { x: number; y: number; width: number; height: number }) => ({
      v: [b.x, b.x + b.width / 2, b.x + b.width],
      h: [b.y, b.y + b.height / 2, b.y + b.height],
    });
    const targets = { v: [0, W / 2, W], h: [0, H / 2, H] };
    for (const p of pieces()) {
      if (p === node) continue;
      const e = edges(p.getClientRect({ relativeTo: layer }));
      targets.v.push(...e.v);
      targets.h.push(...e.h);
    }
    const mine = edges(box);
    const best = (mineArr: number[], targetArr: number[]) => {
      let r: { d: number; at: number } | null = null;
      for (const m of mineArr) for (const t of targetArr) {
        const d = t - m;
        if (Math.abs(d) <= SNAP && (!r || Math.abs(d) < Math.abs(r.d))) r = { d, at: t };
      }
      return r;
    };
    const bv = best(mine.v, targets.v);
    const bh = best(mine.h, targets.h);
    if (bv) node.x(node.x() + bv.d);
    if (bh) node.y(node.y() + bh.d);
    const line = (points: number[]) => new Konva.Line({ points, stroke: '#2E3FD1', strokeWidth: 1, dash: [4, 4], opacity: 0.8 });
    if (bv) guides.add(line([bv.at, 0, bv.at, H]));
    if (bh) guides.add(line([0, bh.at, W, bh.at]));
  }

  // ---------- Tools ----------
  function drawTools() {
    const node = selected();
    const btn = (label: string, icon: string, fn: () => void, danger = false) =>
      h('button', { class: `tool${danger ? ' tool-danger' : ''}`, title: label, 'aria-label': label, disabled: !node, onclick: () => { fn(); dirty = true; layer.batchDraw(); } }, svg(icon));
    fill(tools, 
      btn('Nach vorne', icons.up, () => { node!.moveToTop(); tr.moveToTop(); }),
      btn('Nach hinten', icons.down, () => { node!.moveToBottom(); bgRect.moveToBottom(); }),
      btn('Spiegeln', icons.flip, () => node!.scaleX(-node!.scaleX())),
      btn('Duplizieren', icons.copy, async () => {
        const item = itemById.get(node!.getAttr('itemId'));
        if (!item) return;
        const copy = await addPiece(item, { ...nodeAttrs(node!), x: node!.x() + 24, y: node!.y() + 24 });
        select(copy);
      }),
      btn('Entfernen', icons.trash, () => { node!.destroy(); select(null); }, true),
    );
  }
  drawTools();

  const onKey = (e: KeyboardEvent) => {
    const node = selected();
    if (!node || (e.target as HTMLElement).closest('input, textarea, select')) return;
    if (e.key === 'Backspace' || e.key === 'Delete') { node.destroy(); select(null); dirty = true; }
    const step = e.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { e.preventDefault(); node.x(node.x() + moves[e.key][0]); node.y(node.y() + moves[e.key][1]); dirty = true; }
  };
  window.addEventListener('keydown', onKey);

  // ---------- Drawer with closet ----------
  let cat = 'alle';
  let open = true;
  const hasWishes = items.some((i) => i.wish);
  let withWishes = sessionStorage.getItem('canvas-wishes') === '1';
  const drawDrawer = () => {
    const list = items.filter((i) => (withWishes || !i.wish) && (cat === 'alle' || i.category === cat));
    drawer.classList.toggle('closed', !open);
    fill(drawer, 
      h('button', { class: 'drawer-handle', 'aria-expanded': String(open), onclick: () => { open = !open; drawDrawer(); } },
        svg(open ? icons.down : icons.up), open ? 'Schrank einklappen' : 'Teile hinzufügen'),
      open ? h('div', { class: 'drawer-filters' },
        chips([{ id: 'alle', label: 'Alle' }, ...CATEGORIES], cat, (c) => { cat = c; drawDrawer(); }),
        hasWishes ? h('label', { class: 'check', 'data-tour': 'canvas-wishes' }, h('input', { type: 'checkbox', checked: withWishes, onchange: (e: Event) => { withWishes = (e.target as HTMLInputElement).checked; sessionStorage.setItem('canvas-wishes', withWishes ? '1' : '0'); drawDrawer(); } }), 'Wunschliste') : null,
      ) : null,
      open
        ? items.length
          ? h('div', { class: 'drawer-strip' },
              list.map((i) => {
                const b = h('button', {
                  class: 'drawer-item', draggable: 'true', title: i.name || 'Teil hinzufügen',
                  onclick: async () => select(await addPiece(i)),
                  ondragstart: (e: DragEvent) => e.dataTransfer?.setData('text/item-id', String(i.id)),
                }, sticker(i), wishBadge(i));
                return b;
              }))
          : emptyState('Der Schrank ist leer', 'Füge zuerst Teile hinzu.', h('a', { class: 'btn', href: '#/schrank/neu' }, 'Teile hinzufügen'))
        : null,
    );
  };
  drawDrawer();

  stageHost.addEventListener('dragover', (e) => e.preventDefault());
  stageHost.addEventListener('drop', async (e) => {
    e.preventDefault();
    const id = Number(e.dataTransfer?.getData('text/item-id'));
    const item = itemById.get(id);
    if (!item) return;
    stage.setPointersPositions(e);
    const p = stage.getPointerPosition()!;
    const s = stage.scaleX();
    select(await addPiece(item, { x: p.x / s, y: p.y / s }));
  });

  // ---------- Initial content ----------
  if (existing?.canvas) {
    for (const n of existing.canvas.nodes) {
      const item = itemById.get(n.itemId);
      if (item) await addPiece(item, n);
    }
  } else {
    const preset = sessionStorage.getItem('canvas-preset');
    sessionStorage.removeItem('canvas-preset');
    const ids: number[] = preset ? JSON.parse(preset) : [];
    const n = ids.length;
    for (const [k, id] of ids.entries()) {
      const item = itemById.get(id);
      if (item) await addPiece(item, { x: W / 2 + (k % 2 ? 70 : -70) * (n > 2 ? 1 : 0), y: (H / (n + 1)) * (k + 1) });
    }
  }
  dirty = false;
  fit();

  function nodeAttrs(n: Konva.Image): CanvasNode {
    return { itemId: n.getAttr('itemId'), x: n.x(), y: n.y(), width: n.width(), height: n.height(), scaleX: n.scaleX(), scaleY: n.scaleY(), rotation: n.rotation() };
  }

  async function save() {
    const nodes = pieces().map(nodeAttrs);
    if (!nodes.length) { toast('Füge mindestens ein Teil hinzu', 'error'); return; }
    select(null);
    guides.destroyChildren();
    const scale = stage.scaleX();
    stage.scale({ x: 1, y: 1 });
    stage.size({ width: W, height: H });
    const thumbnail = await (stage.toBlob({ pixelRatio: 1, mimeType: 'image/jpeg', quality: 0.88 }) as Promise<Blob>);
    stage.scale({ x: scale, y: scale });
    stage.size({ width: W * scale, height: H * scale });
    const data: Omit<Outfit, 'id' | 'createdAt'> = {
      type: 'collage',
      name: nameInput.value.trim(),
      tags: parseTags(tagsInput.value),
      thumbnail,
      canvas: { bg, width: W, height: H, nodes },
      itemIds: [...new Set(nodes.map((n) => n.itemId))],
      updatedAt: Date.now(),
    };
    if (existing && !asCopy) await db.outfits.update(existing.id!, data);
    else await db.outfits.add({ ...data, createdAt: Date.now() });
    dirty = false;
    toast('Outfit gespeichert');
    location.hash = '#/outfits';
  }

  const beforeUnload = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
  window.addEventListener('beforeunload', beforeUnload);

  return () => {
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('beforeunload', beforeUnload);
    stage.destroy();
  };
}
