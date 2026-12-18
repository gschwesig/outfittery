import Konva from 'konva';
import { db, type CanvasNode, type OutfitCanvas } from '../db';
import { blobUrl } from '../ui';

/** How a piece looks on the collage. Shared with the editor, so a re-drawn preview matches a saved one. */
export const PIECE_STYLE = { shadowColor: '#1C2333', shadowBlur: 14, shadowOpacity: 0.14, shadowOffsetY: 6 };

export function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = blobUrl(blob);
  return img.decode().then(() => img);
}

/** Konva attributes for a stored piece; x and y are its centre. */
export const nodeConfig = (n: CanvasNode, image: HTMLImageElement) => ({
  image,
  width: n.width, height: n.height,
  offsetX: n.width / 2, offsetY: n.height / 2,
  x: n.x, y: n.y,
  scaleX: n.scaleX, scaleY: n.scaleY,
  rotation: n.rotation,
  ...PIECE_STYLE,
});

/** Draw a collage's preview off screen, the same way the editor does when saving. */
async function renderThumbnail(canvas: OutfitCanvas, images: Map<number, Blob>): Promise<Blob> {
  const stage = new Konva.Stage({ container: document.createElement('div'), width: canvas.width, height: canvas.height });
  try {
    const layer = new Konva.Layer();
    stage.add(layer);
    layer.add(new Konva.Rect({ x: 0, y: 0, width: canvas.width, height: canvas.height, fill: canvas.bg }));
    for (const n of canvas.nodes) {
      const blob = images.get(n.itemId);
      if (blob) layer.add(new Konva.Image(nodeConfig(n, await loadImage(blob))));
    }
    return await (stage.toBlob({ pixelRatio: 1, mimeType: 'image/jpeg', quality: 0.88 }) as Promise<Blob>);
  } finally {
    stage.destroy();
  }
}

/**
 * After a piece's picture changed (turned, touched up): adjust its size in every collage with `resize`,
 * then draw those collages' previews again so lists and the planner show the new picture.
 */
export async function refreshOutfitsWith(itemId: number, resize: (n: CanvasNode) => CanvasNode) {
  const outfits = (await db.outfits.where('itemIds').equals(itemId).toArray()).filter((o) => o.canvas);
  for (const o of outfits) {
    const canvas = { ...o.canvas!, nodes: o.canvas!.nodes.map((n) => (n.itemId === itemId ? resize(n) : n)) };
    const items = await db.items.bulkGet([...new Set(canvas.nodes.map((n) => n.itemId))]);
    const images = new Map(items.filter((i) => !!i).map((i) => [i!.id!, i!.image]));
    let thumbnail = o.thumbnail;
    try {
      thumbnail = await renderThumbnail(canvas, images);
    } catch (err) {
      console.warn('[vorschau]', err); // the old preview is better than none
    }
    await db.outfits.update(o.id!, { canvas, thumbnail });
  }
}
