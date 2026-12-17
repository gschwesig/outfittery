import { db, CATEGORIES, categoryLabel, getSetting, type Category } from '../db';
import { h, fill, svg, icons, blobUrl, toast, parseTags, isTouch, safeLink, rotateButtons } from '../ui';
import { prepareItemImage, rotateItem, type Box } from '../images';
import type { Recognition } from '../recognize';
import { suggestName, type Kind } from '../recognize/labels';
import { editCutout } from '../cutout-editor';
import { field } from './closet';
import { onPaste, pasteButton, pasteFromClipboard, looksLikeUrl, type Pasted } from '../clipboard';

interface Entry {
  file: File;
  state: 'wartet' | 'läuft' | 'fertig' | 'fehler';
  progress: string;
  image?: Blob;
  original?: Blob;
  box?: Box;
  wasSticker?: boolean;
  useOriginal: boolean;
  name: string;
  category: Category;
  color: string;
  brand: string;
  price: string;
  tags: string;
  link: string;
  /** What the recognition suggested; fields still equal to it may follow a different pick. */
  recognized?: Recognition;
  kind?: Kind;
  /** Counts recognitions after turning, so only the newest one lands. */
  recogRun?: number;
  rerecognizing?: boolean;
  error?: string;
  el: HTMLElement;
}

export const addWishesView = (root: HTMLElement) => addItemsView(root, {}, new URLSearchParams(), true);

export function addItemsView(root: HTMLElement, _p?: Record<string, string>, _q?: URLSearchParams, wish = false) {
  const base = wish ? '#/wunschliste' : '#/schrank';
  const entries: Entry[] = [];
  let pendingLink = '';
  let recognizedAny = false;
  let running = false;
  let alive = true;
  let lastCategory: Category = 'oberteile';

  const list = h('div', { class: 'add-list' });
  const saveBar = h('div', { class: 'save-bar', hidden: true });
  const input = h('input', {
    type: 'file',
    accept: 'image/*',
    multiple: true,
    hidden: true,
    onchange: () => { addFiles([...(input.files ?? [])]); input.value = ''; },
  });
  const camera = h('input', {
    type: 'file',
    accept: 'image/*',
    capture: 'environment',
    hidden: true,
    onchange: () => { addFiles([...(camera.files ?? [])]); camera.value = ''; },
  });

  const touchPick = h(
    'div',
    { class: 'touch-pick' },
    h('button', { class: 'big-btn big-btn-primary', onclick: () => camera.click() },
      svg(icons.camera, 'icon icon-lg'), h('strong', null, 'Foto aufnehmen'), h('span', null, 'Teil hinlegen oder aufhängen, dann fotografieren')),
    h('button', { class: 'big-btn', onclick: () => input.click() },
      svg(icons.gallery, 'icon icon-lg'), h('strong', null, 'Aus Fotos wählen'), h('span', null, 'Mehrere auf einmal möglich')),
    pasteButton(pasted, wish ? 'Kopiertes Produktbild oder Link aus dem Shop' : 'Kopiertes Bild, z. B. ein Motiv aus Fotos'),
    h('p', { class: 'muted touch-pick-note' }, 'Der Hintergrund wird automatisch entfernt. Bilder, die schon ausgeschnitten sind, bleiben unverändert.'),
  );

  const drop = h(
    'div',
    { class: 'dropzone', tabindex: '0', role: 'button', onclick: () => input.click(),
      onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
    svg(icons.camera, 'icon icon-xl'),
    h('strong', null, wish ? 'Bild einfügen (⌘V), auswählen oder hierher ziehen' : 'Fotos auswählen, hierher ziehen oder mit ⌘V einfügen'),
    h('span', { class: 'muted' }, wish ? 'Im Shop mit Rechtsklick „Bild kopieren“, dann hier einfügen. Einen kopierten Link fügst du genauso ein, er landet beim zuletzt hinzugefügten Teil. ' : '', 'Mehrere auf einmal möglich. Im Auswahldialog findest du links auch deine Fotos-Mediathek. Bilder mit transparentem Hintergrund (Sticker) bleiben, wie sie sind; bei allen anderen wird der Hintergrund entfernt.'),
  );
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    addFiles([...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith('image/')));
  });

  /** Pasted images become entries; a pasted link goes to the newest entry without one, or waits for the next. */
  function pasted(p: Pasted) {
    if (p.files.length) addFiles(p.files);
    if (wish && looksLikeUrl(p.text)) {
      const target = [...entries].reverse().find((e) => !e.link);
      if (target) {
        target.link = p.text;
        if (target.state === 'fertig' || target.state === 'fehler') drawEntry(target);
      } else pendingLink = p.text;
      toast('Link übernommen');
    } else if (!p.files.length) {
      toast(wish ? 'In der Zwischenablage ist weder ein Bild noch ein Link.' : 'In der Zwischenablage ist kein Bild.', 'error');
    }
  }

  function addFiles(files: File[]) {
    for (const file of files) {
      const entry: Entry = {
        file, state: 'wartet', progress: 'Wartet', useOriginal: false,
        name: '', category: lastCategory, color: '', brand: '', price: '', tags: '', link: pendingLink,
        el: h('article', { class: 'add-card' }),
      };
      pendingLink = '';
      entries.push(entry);
      list.append(entry.el);
      drawEntry(entry);
    }
    drawSaveBar();
    run();
  }

  async function run() {
    if (running) return;
    running = true;
    for (const e of entries) {
      if (!alive) break;
      if (e.state !== 'wartet') continue;
      e.state = 'läuft';
      e.progress = 'Stelle frei';
      drawEntry(e);
      try {
        const r = await prepareItemImage(e.file, (label, frac) => {
          e.progress = `${label} ${Math.round(frac * 100)} %`;
          const p = e.el.querySelector('.add-progress');
          if (p) p.textContent = e.progress;
        });
        Object.assign(e, r);
        if (alive && (await getSetting('recognize', true))) await recognizeEntry(e);
        e.state = 'fertig';
      } catch (err) {
        console.error(err);
        e.state = 'fehler';
        e.error = 'Das Freistellen hat nicht geklappt. Du kannst das Originalbild verwenden.';
        e.original = e.file;
        e.useOriginal = true;
      }
      drawEntry(e);
      drawSaveBar();
    }
    running = false;
  }

  /** Suggest kind, category, colour and name. Failing is fine: the fields just stay empty. */
  async function recognizeEntry(e: Entry) {
    try {
      const { recognize } = await import('../recognize');
      const r = await recognize(e.image ?? e.file, (label, frac) => {
        e.progress = frac < 1 ? `${label} ${Math.round(frac * 100)} %` : label;
        const p = e.el.querySelector('.add-progress');
        if (p) p.textContent = e.progress;
      });
      e.recognized = r;
      recognizedAny = true;
      applyKind(e, r.kinds[0]);
      if (!e.color && r.colour) e.color = r.colour.de;
    } catch (err) {
      console.warn('[erkennung]', err);
    }
  }

  /** Take a recognised kind: category, and the name unless the user wrote their own. */
  function applyKind(e: Entry, kind: Kind) {
    const r = e.recognized!;
    const oldName = e.kind ? nameFor(e.kind, r) : '';
    if (!e.name || e.name === oldName) e.name = nameFor(kind, r);
    e.kind = kind;
    e.category = kind.cat;
  }
  const nameFor = (kind: Kind, r: Recognition) => suggestName(kind, r.colour);

  /**
   * Recognise again after turning: a sideways photo is often recognised wrongly. Fields the user changed stay;
   * only those still showing the old suggestion follow the new one.
   */
  async function rerecognize(e: Entry) {
    if (!e.image || !(await getSetting('recognize', true))) return;
    const run = (e.recogRun = (e.recogRun ?? 0) + 1);
    e.rerecognizing = true;
    drawEntry(e);
    try {
      const { recognize } = await import('../recognize');
      const r = await recognize(e.image);
      if (!alive || run !== e.recogRun || !entries.includes(e)) return;
      const prev = e.recognized;
      const oldName = prev && e.kind ? nameFor(e.kind, prev) : '';
      const keepCategory = !!e.kind && e.category !== e.kind.cat;
      if (!e.color || e.color === prev?.colour?.de) e.color = r.colour?.de ?? '';
      const kind = r.kinds[0];
      if (!e.name || e.name === oldName) e.name = nameFor(kind, r);
      e.recognized = r;
      e.kind = kind;
      if (!keepCategory) e.category = kind.cat;
      recognizedAny = true;
    } catch (err) {
      console.warn('[erkennung]', err);
    } finally {
      if (run === e.recogRun) {
        e.rerecognizing = false;
        if (alive && entries.includes(e)) drawEntry(e);
      }
    }
  }

  function drawEntry(e: Entry) {
    const remove = h('button', {
      class: 'icon-btn', 'aria-label': 'Entfernen',
      onclick: () => { entries.splice(entries.indexOf(e), 1); e.el.remove(); drawSaveBar(); },
    }, svg('<path d="M6 6l12 12M18 6L6 18"/>'));

    if (e.state === 'wartet' || e.state === 'läuft') {
      fill(e.el, 
        h('div', { class: 'add-img is-loading' }, h('img', { src: blobUrl(e.file), alt: '' })),
        h('div', { class: 'add-body' }, h('p', { class: 'add-progress' }, e.progress), h('p', { class: 'muted' }, e.file.name)),
        e.state === 'wartet' ? remove : null,
      );
      return;
    }

    const shown = e.useOriginal ? e.original ?? e.file : e.image!;
    const bind = (key: 'name' | 'color' | 'brand' | 'price' | 'tags' | 'link', input: HTMLInputElement) => {
      input.value = e[key];
      input.addEventListener('input', () => { e[key] = input.value; });
      return input;
    };
    const catSel = h('select', {
      onchange: () => { e.category = catSel.value as Category; lastCategory = e.category; },
    }, CATEGORIES.map((c) => h('option', { value: c.id, selected: c.id === e.category }, c.label)));

    fill(e.el, 
      h(
        'div',
        { class: 'add-img' },
        h('img', { class: e.useOriginal ? '' : 'sticker', src: blobUrl(shown), alt: '' }),
        e.original && e.image
          ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Bildversion' },
              h('button', { class: e.useOriginal ? '' : 'on', onclick: () => { e.useOriginal = false; drawEntry(e); } }, 'Freigestellt'),
              h('button', { class: e.useOriginal ? 'on' : '', onclick: () => { e.useOriginal = true; drawEntry(e); } }, 'Original'),
            )
          : e.wasSticker ? h('span', { class: 'note' }, 'Sticker übernommen') : null,
        h('div', { class: 'img-tools' },
        e.original && e.image && e.box
          ? h('button', {
              class: 'btn btn-quiet btn-sm', 'data-tour': 'touch-up',
              onclick: async () => {
                const r = await editCutout(e.original!, e.image!, e.box!);
                if (!r) return;
                Object.assign(e, r, { useOriginal: false });
                drawEntry(e);
              },
            }, svg(icons.edit), 'Nachbessern')
          : null,
        rotateButtons(async (turns) => {
          // A failed cut-out has no image: then only the original is shown and turned.
          const r = await rotateItem({ image: e.image ?? e.original ?? e.file, original: e.image ? e.original : undefined, box: e.box }, turns);
          if (e.image) Object.assign(e, r);
          else e.original = r.image;
          drawEntry(e);
          if (e.recognized) void rerecognize(e);
        }),
        ),
      ),
      h(
        'div',
        { class: 'add-body' },
        e.error ? h('p', { class: 'error' }, e.error) : null,
        e.rerecognizing
          ? h('div', { class: 'recognized' }, h('span', { class: 'muted' }, 'Erkenne nach dem Drehen neu …'))
          : e.recognized && e.kind
          ? h('div', { class: 'recognized', 'data-tour': 'recognized' },
              h('span', { class: 'muted' }, 'Erkannt:'),
              e.recognized.kinds.map((k) =>
                h('button', {
                  class: `chip${k === e.kind ? ' on' : ''}`, 'aria-pressed': String(k === e.kind),
                  onclick: () => { applyKind(e, k); drawEntry(e); },
                }, k.de, k.cat !== e.kind!.cat ? h('span', { class: 'chip-note' }, ` · ${categoryLabel(k.cat)}`) : null)),
            )
          : null,
        h('div', { class: 'form-grid' },
          field('Kategorie', catSel),
          field('Name', bind('name', h('input', { placeholder: categoryLabel(e.category) }))),
          field('Farbe', bind('color', h('input', { placeholder: 'z. B. Schwarz' }))),
          field('Marke', bind('brand', h('input', { placeholder: 'optional' }))),
          field('Preis (€)', bind('price', h('input', { type: 'number', min: '0', step: '0.01', placeholder: 'optional' }))),
          field('Tags', bind('tags', h('input', { placeholder: 'sommer, büro' }))),
          wish ? field('Link zum Shop', bind('link', h('input', { type: 'url', placeholder: 'https://…' })), true) : null,
        ),
      ),
      remove,
    );
  }

  function drawSaveBar() {
    const ready = entries.filter((e) => e.state === 'fertig' || e.state === 'fehler');
    const pending = entries.length - ready.length;
    saveBar.hidden = entries.length === 0;
    fill(saveBar, 
      h('span', null, pending ? `${pending} ${pending === 1 ? 'Bild wird' : 'Bilder werden'} noch verarbeitet` : `${ready.length} ${ready.length === 1 ? 'Teil' : 'Teile'} bereit`),
      h('button', { class: 'btn btn-primary', disabled: !ready.length, onclick: saveAll }, `${ready.length || ''} ${ready.length === 1 ? 'Teil' : 'Teile'} speichern`.trim()),
    );
  }

  async function saveAll() {
    const ready = entries.filter((e) => e.state === 'fertig' || e.state === 'fehler');
    const now = Date.now();
    await db.items.bulkAdd(
      ready.map((e, i) => {
        const price = parseFloat(e.price);
        return {
          image: e.useOriginal ? e.original ?? e.file : e.image!,
          original: e.useOriginal ? undefined : e.original,
          box: e.useOriginal ? undefined : e.box,
          category: e.category,
          name: e.name.trim(),
          color: e.color.trim(),
          brand: e.brand.trim(),
          price: Number.isFinite(price) ? price : undefined,
          tags: parseTags(e.tags),
          link: safeLink(e.link),
          wish: wish || undefined,
          createdAt: now + i,
        };
      }),
    );
    for (const e of ready) { entries.splice(entries.indexOf(e), 1); e.el.remove(); }
    toast(`${ready.length} ${ready.length === 1 ? 'Teil' : 'Teile'} gespeichert`);
    if (!entries.length) location.hash = base;
    else drawSaveBar();
  }

  root.append(
    h('header', { class: 'page-head' },
      h('div', null, h('a', { class: 'back', href: base }, svg(icons.left), wish ? 'Wunschliste' : 'Schrank'), h('h1', null, wish ? 'Wünsche hinzufügen' : 'Teile hinzufügen')),
      isTouch() ? null : h('div', { class: 'page-actions' },
        h('button', { class: 'btn', 'data-tour': 'paste', onclick: () => pasteFromClipboard(pasted) }, svg(icons.paste), 'Einfügen')),
    ),
    isTouch() ? touchPick : drop, input, camera, list, saveBar,
  );

  const stopPaste = onPaste(pasted);
  return () => {
    alive = false;
    stopPaste();
    // The iPhone keeps little memory for a tab: drop the recognition model once we're done adding.
    if (recognizedAny) import('../recognize').then((m) => m.releaseRecognizer());
  };
}
