/**
 * The main colour of a cut-out, read from its pixels. Transparent pixels (the removed background) don't count.
 * Each pixel is sorted into one of the named colours; the one covering the most of the item wins.
 */

export type ColourId =
  | 'schwarz' | 'weiss' | 'grau' | 'beige' | 'braun' | 'rot' | 'rosa' | 'orange'
  | 'gelb' | 'gruen' | 'hellblau' | 'blau' | 'dunkelblau' | 'lila';

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function nameColour(r: number, g: number, b: number): ColourId {
  const [h, s, l] = hsl(r, g, b);
  if (l < 0.16) return 'schwarz';
  if (l > 0.9 && s < 0.5) return 'weiss';
  // Weakly coloured: grey, or beige/brown when warm
  if (s < 0.16 || (s < 0.28 && (l < 0.25 || l > 0.8))) {
    if (h >= 20 && h <= 60 && s > 0.08) return l > 0.55 ? 'beige' : 'braun';
    if (l > 0.82) return 'weiss';
    return l < 0.22 ? 'schwarz' : 'grau';
  }
  if (h < 12 || h >= 340) return l > 0.68 ? 'rosa' : l < 0.3 && s < 0.6 ? 'braun' : 'rot';
  if (h < 45) {
    if (l < 0.42 || (s < 0.5 && l < 0.55)) return 'braun';
    if (l > 0.7 || s < 0.45) return 'beige';
    return 'orange';
  }
  if (h < 68) return l < 0.35 ? 'braun' : s < 0.45 && l > 0.6 ? 'beige' : 'gelb';
  if (h < 165) return 'gruen';
  if (h < 182) return l > 0.6 ? 'hellblau' : 'gruen'; // teal: green when dark, light blue when pale
  if (h < 255) return l > 0.62 ? 'hellblau' : l < 0.3 ? 'dunkelblau' : 'blau';
  if (h < 290) return l < 0.25 ? 'dunkelblau' : 'lila';
  return l > 0.6 ? 'rosa' : 'lila';
}

/** Shares of each colour among the opaque pixels, largest first. `rgba` as from getImageData. */
export function colourShares(rgba: Uint8ClampedArray | Uint8Array, step = 1): { id: ColourId; share: number }[] {
  const counts = new Map<ColourId, number>();
  let total = 0;
  for (let p = 0; p < rgba.length; p += 4 * step) {
    if (rgba[p + 3] < 200) continue;
    const c = nameColour(rgba[p], rgba[p + 1], rgba[p + 2]);
    counts.set(c, (counts.get(c) ?? 0) + 1);
    total++;
  }
  return [...counts].map(([id, n]) => ({ id, share: n / Math.max(1, total) })).sort((a, b) => b.share - a.share);
}
