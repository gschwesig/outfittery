import type { Category } from '../db';

/**
 * What the recognition can tell apart. `en` is what the model reads (it was trained in English),
 * `de` is what the user sees, `g` is the grammatical gender for the colour adjective
 * (m: Blauer Pullover, f: Blaue Bluse, n: Blaues Kleid, pl: Blaue Sneaker).
 *
 * Changing this list means running `npm run embed-labels` again.
 */
export interface Kind { id: string; de: string; g: 'm' | 'f' | 'n' | 'pl'; cat: Category; en: string }

export const KINDS: Kind[] = [
  { id: 'tshirt', de: 'T-Shirt', g: 'n', cat: 'oberteile', en: 't-shirt' },
  { id: 'top', de: 'Top', g: 'n', cat: 'oberteile', en: 'tank top' },
  { id: 'bluse', de: 'Bluse', g: 'f', cat: 'oberteile', en: 'blouse' },
  { id: 'hemd', de: 'Hemd', g: 'n', cat: 'oberteile', en: 'button-up shirt' },
  { id: 'longsleeve', de: 'Langarmshirt', g: 'n', cat: 'oberteile', en: 'long sleeve top' },
  { id: 'polo', de: 'Poloshirt', g: 'n', cat: 'oberteile', en: 'polo shirt' },
  { id: 'pullover', de: 'Pullover', g: 'm', cat: 'oberteile', en: 'sweater' },
  { id: 'strickjacke', de: 'Strickjacke', g: 'f', cat: 'oberteile', en: 'cardigan' },
  { id: 'hoodie', de: 'Hoodie', g: 'm', cat: 'oberteile', en: 'hoodie' },
  { id: 'sweatshirt', de: 'Sweatshirt', g: 'n', cat: 'oberteile', en: 'sweatshirt' },

  { id: 'jeans', de: 'Jeans', g: 'f', cat: 'hosen', en: 'jeans' },
  { id: 'hose', de: 'Hose', g: 'f', cat: 'hosen', en: 'trousers' },
  { id: 'jogginghose', de: 'Jogginghose', g: 'f', cat: 'hosen', en: 'sweatpants' },
  { id: 'leggings', de: 'Leggings', g: 'pl', cat: 'hosen', en: 'leggings' },
  { id: 'shorts', de: 'Shorts', g: 'pl', cat: 'hosen', en: 'shorts' },
  { id: 'rock', de: 'Rock', g: 'm', cat: 'hosen', en: 'skirt' },

  { id: 'kleid', de: 'Kleid', g: 'n', cat: 'kleider', en: 'dress' },
  { id: 'jumpsuit', de: 'Jumpsuit', g: 'm', cat: 'kleider', en: 'jumpsuit' },

  { id: 'jacke', de: 'Jacke', g: 'f', cat: 'jacken', en: 'jacket' },
  { id: 'jeansjacke', de: 'Jeansjacke', g: 'f', cat: 'jacken', en: 'denim jacket' },
  { id: 'lederjacke', de: 'Lederjacke', g: 'f', cat: 'jacken', en: 'leather jacket' },
  { id: 'daunenjacke', de: 'Daunenjacke', g: 'f', cat: 'jacken', en: 'puffer jacket' },
  { id: 'mantel', de: 'Mantel', g: 'm', cat: 'jacken', en: 'coat' },
  { id: 'blazer', de: 'Blazer', g: 'm', cat: 'jacken', en: 'blazer' },

  { id: 'sneaker', de: 'Sneaker', g: 'pl', cat: 'schuhe', en: 'sneakers' },
  { id: 'stiefel', de: 'Stiefel', g: 'pl', cat: 'schuhe', en: 'boots' },
  { id: 'stiefeletten', de: 'Stiefeletten', g: 'pl', cat: 'schuhe', en: 'ankle boots' },
  { id: 'pumps', de: 'Pumps', g: 'pl', cat: 'schuhe', en: 'high heels' },
  { id: 'sandalen', de: 'Sandalen', g: 'pl', cat: 'schuhe', en: 'sandals' },
  { id: 'ballerinas', de: 'Ballerinas', g: 'pl', cat: 'schuhe', en: 'ballet flats' },
  { id: 'loafer', de: 'Loafer', g: 'pl', cat: 'schuhe', en: 'loafers' },

  { id: 'handtasche', de: 'Handtasche', g: 'f', cat: 'taschen', en: 'handbag' },
  { id: 'shopper', de: 'Shopper', g: 'm', cat: 'taschen', en: 'tote bag' },
  { id: 'umhaengetasche', de: 'Umhängetasche', g: 'f', cat: 'taschen', en: 'crossbody bag' },
  { id: 'clutch', de: 'Clutch', g: 'f', cat: 'taschen', en: 'clutch bag' },
  { id: 'rucksack', de: 'Rucksack', g: 'm', cat: 'taschen', en: 'backpack' },

  { id: 'guertel', de: 'Gürtel', g: 'm', cat: 'accessoires', en: 'belt' },
  { id: 'muetze', de: 'Mütze', g: 'f', cat: 'accessoires', en: 'beanie' },
  { id: 'hut', de: 'Hut', g: 'm', cat: 'accessoires', en: 'hat' },
  { id: 'cap', de: 'Cap', g: 'f', cat: 'accessoires', en: 'baseball cap' },
  { id: 'schal', de: 'Schal', g: 'm', cat: 'accessoires', en: 'scarf' },
  { id: 'sonnenbrille', de: 'Sonnenbrille', g: 'f', cat: 'accessoires', en: 'sunglasses' },
  { id: 'handschuhe', de: 'Handschuhe', g: 'pl', cat: 'accessoires', en: 'gloves' },
  { id: 'uhr', de: 'Uhr', g: 'f', cat: 'accessoires', en: 'wrist watch' },

  { id: 'kette', de: 'Kette', g: 'f', cat: 'schmuck', en: 'necklace' },
  { id: 'ohrringe', de: 'Ohrringe', g: 'pl', cat: 'schmuck', en: 'earrings' },
  { id: 'ring', de: 'Ring', g: 'm', cat: 'schmuck', en: 'ring' },
  { id: 'armband', de: 'Armband', g: 'n', cat: 'schmuck', en: 'bracelet' },
];

/** Colours, with the adjective stem (null: the word doesn't change, e.g. "Rosa Kleid"). */
export interface Colour { id: string; de: string; stem: string | null; en: string }

export const COLOURS: Colour[] = [
  { id: 'schwarz', de: 'Schwarz', stem: 'Schwarz', en: 'black' },
  { id: 'weiss', de: 'Weiß', stem: 'Weiß', en: 'white' },
  { id: 'grau', de: 'Grau', stem: 'Grau', en: 'grey' },
  { id: 'beige', de: 'Beige', stem: null, en: 'beige' },
  { id: 'braun', de: 'Braun', stem: 'Braun', en: 'brown' },
  { id: 'rot', de: 'Rot', stem: 'Rot', en: 'red' },
  { id: 'rosa', de: 'Rosa', stem: null, en: 'pink' },
  { id: 'orange', de: 'Orange', stem: null, en: 'orange' },
  { id: 'gelb', de: 'Gelb', stem: 'Gelb', en: 'yellow' },
  { id: 'gruen', de: 'Grün', stem: 'Grün', en: 'green' },
  { id: 'hellblau', de: 'Hellblau', stem: 'Hellblau', en: 'light blue' },
  { id: 'blau', de: 'Blau', stem: 'Blau', en: 'blue' },
  { id: 'dunkelblau', de: 'Dunkelblau', stem: 'Dunkelblau', en: 'navy blue' },
  { id: 'lila', de: 'Lila', stem: null, en: 'purple' },
  { id: 'gold', de: 'Gold', stem: 'Golden', en: 'gold' },
  { id: 'silber', de: 'Silber', stem: 'Silbern', en: 'silver' },
];

/** Prompts per kind; their embeddings are averaged, which is steadier than a single wording. */
export const kindPrompts = (k: Kind) => [`a photo of ${article(k.en)}`, `${article(k.en)}`, `${k.en}, product photo`];
export const colourPrompts = (c: Colour) => [`a ${c.en} piece of clothing`, `${c.en} fashion item`, `a photo of something ${c.en}`];

function article(en: string) {
  if (/s$/.test(en) && !/dress$/.test(en)) return en; // plurals: jeans, sneakers, shorts
  return /^[aeiou]/.test(en) ? `an ${en}` : `a ${en}`;
}

/** "Blaue Bluse", "Rosa Kleid", "Schwarzer Pullover". */
export function suggestName(kind: Kind, colour?: Colour): string {
  if (!colour) return kind.de;
  if (!colour.stem) return `${colour.de} ${kind.de}`;
  const ending = { m: 'er', f: 'e', n: 'es', pl: 'e' }[kind.g];
  return `${colour.stem}${ending} ${kind.de}`; // Goldene, Silberner …
}
