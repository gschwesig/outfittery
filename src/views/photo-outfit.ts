import { db } from '../db';
import { h, fill, svg, icons, blobUrl, toast, parseTags, today, fmtDate, isTouch } from '../ui';
import { resize } from '../images';
import { pickItems, sticker } from '../pickers';
import { field } from './closet';
import { onPaste, pasteButton, type Pasted } from '../clipboard';

export async function photoOutfitView(root: HTMLElement, params: Record<string, string>, query: URLSearchParams) {
  const existing = params.id ? await db.outfits.get(Number(params.id)) : undefined;
  const planDate = query.get('datum');
  let photo: Blob | undefined = existing?.photo;
  let linked: number[] = existing?.itemIds ?? [];

  const name = h('input', { value: existing?.name ?? '', placeholder: planDate ? `Outfit vom ${fmtDate(planDate)}` : 'z. B. Sonntag im Park' });
  const tags = h('input', { value: existing?.tags.join(', ') ?? '', placeholder: 'freizeit, herbst' });
  const photoBox = h('div', { class: 'photo-box' });
  const linkedBox = h('div', { class: 'linked' });
  const input = h('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onchange: async () => {
      const f = input.files?.[0];
      if (!f) return;
      photo = await resize(f, 1800, 'image/jpeg', 0.88);
      drawPhoto();
    },
  });

  const camera = h('input', {
    type: 'file', accept: 'image/*', capture: 'environment', hidden: true,
    onchange: async () => {
      const f = camera.files?.[0];
      camera.value = '';
      if (!f) return;
      photo = await resize(f, 1800, 'image/jpeg', 0.88);
      drawPhoto();
    },
  });

  const pasted = async (p: Pasted) => {
    const f = p.files[0];
    if (!f) { toast('In der Zwischenablage ist kein Bild.', 'error'); return; }
    photo = await resize(f, 1800, 'image/jpeg', 0.88);
    drawPhoto();
  };

  const drawPhoto = () => {
    if (!photo && isTouch()) {
      fill(photoBox,
        h('div', { class: 'touch-pick' },
          h('button', { class: 'big-btn big-btn-primary', onclick: () => camera.click() },
            svg(icons.camera, 'icon icon-lg'), h('strong', null, 'Foto aufnehmen'), h('span', null, 'Zum Beispiel ein Spiegel-Selfie')),
          h('button', { class: 'big-btn', onclick: () => input.click() },
            svg(icons.gallery, 'icon icon-lg'), h('strong', null, 'Aus Fotos wählen'), h('span', null, 'Ein Ganzkörperfoto von dir im Outfit')),
          pasteButton(pasted, 'Ein kopiertes Foto, z. B. eine Outfit-Inspiration')));
      return;
    }
    fill(photoBox, 
      photo
        ? h('img', { src: blobUrl(photo), alt: 'Outfit-Foto' })
        : h('div', { class: 'dropzone dropzone-tall', role: 'button', tabindex: '0', onclick: () => input.click(),
            onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') input.click(); } },
            svg(icons.camera, 'icon icon-xl'), h('strong', null, 'Foto von dir im Outfit wählen'),
            h('span', { class: 'muted' }, 'Am besten ein Ganzkörperfoto, z. B. ein Spiegel-Selfie. Ein kopiertes Bild fügst du mit ⌘V ein.')),
      photo ? h('button', { class: 'btn btn-sm photo-change', onclick: () => { if (isTouch()) { photo = undefined; drawPhoto(); } else input.click(); } }, 'Anderes Foto') : null,
    );
  };
  photoBox.addEventListener('dragover', (e) => e.preventDefault());
  photoBox.addEventListener('drop', async (e) => {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f?.type.startsWith('image/')) { photo = await resize(f, 1800, 'image/jpeg', 0.88); drawPhoto(); }
  });

  const drawLinked = async () => {
    const items = (await db.items.bulkGet(linked)).filter(Boolean);
    fill(linkedBox, 
      h('div', { class: 'linked-strip' },
        items.map((i) =>
          h('div', { class: 'linked-item', title: i!.name },
            sticker(i!),
            h('button', { class: 'linked-remove', 'aria-label': `${i!.name || 'Teil'} entfernen`, onclick: () => { linked = linked.filter((x) => x !== i!.id); drawLinked(); } }, '–'),
          ),
        ),
      ),
      h('button', { class: 'btn btn-quiet', onclick: async () => {
        const r = await pickItems(linked, 'Welche Teile trägst du auf dem Foto?');
        if (r) { linked = r; drawLinked(); }
      } }, svg(icons.link), linked.length ? 'Weitere Teile verknüpfen' : 'Teile aus dem Schrank verknüpfen'),
    );
  };

  async function save() {
    if (!photo) { toast('Wähle zuerst ein Foto', 'error'); return; }
    const thumbnail = await resize(photo, 700, 'image/jpeg', 0.85);
    const data = {
      type: 'photo' as const,
      name: name.value.trim() || (planDate ? `Outfit vom ${fmtDate(planDate)}` : ''),
      tags: parseTags(tags.value),
      photo, thumbnail, itemIds: linked, updatedAt: Date.now(),
    };
    let id = existing?.id;
    if (id) await db.outfits.update(id, data);
    else id = await db.outfits.add({ ...data, createdAt: Date.now() });
    if (planDate) {
      await db.plans.put({ date: planDate, outfitId: id, worn: planDate <= today() });
      toast('Outfit gespeichert und im Planer eingetragen');
      location.hash = `#/planer?datum=${planDate}`;
    } else {
      toast('Outfit gespeichert');
      location.hash = '#/outfits';
    }
  }

  root.append(
    h('header', { class: 'page-head' },
      h('div', null,
        h('a', { class: 'back', href: planDate ? `#/planer?datum=${planDate}` : '#/outfits' }, svg(icons.left), planDate ? 'Planer' : 'Outfits'),
        h('h1', null, existing ? 'Foto-Outfit bearbeiten' : 'Outfit aus Foto')),
    ),
    h('div', { class: 'photo-layout' },
      photoBox,
      h('div', { class: 'photo-side' },
        field('Name', name), field('Tags, mit Komma getrennt', tags),
        h('h3', null, 'Getragene Teile'),
        h('p', { class: 'muted' }, 'Verknüpfte Teile zählen in der Statistik mit, wenn du das Outfit trägst.'),
        linkedBox,
        h('button', { class: 'btn btn-primary btn-block', onclick: save }, 'Outfit speichern'),
      ),
    ),
    input, camera,
  );
  drawPhoto();
  drawLinked();
  return onPaste(pasted);
}
