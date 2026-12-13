import { getSetting } from './db';

export interface Place { name: string; latitude: number; longitude: number }
export interface DayWeather { max: number; min: number; label: string }

const LABELS: [number[], string][] = [
  [[0], 'Klar'], [[1, 2], 'Heiter'], [[3], 'Bewölkt'], [[45, 48], 'Nebel'],
  [[51, 53, 55, 56, 57], 'Niesel'], [[61, 63, 65, 66, 67, 80, 81, 82], 'Regen'],
  [[71, 73, 75, 77, 85, 86], 'Schnee'], [[95, 96, 99], 'Gewitter'],
];
const label = (code: number) => LABELS.find(([c]) => c.includes(code))?.[1] ?? '';

/** Look up a place by name (Open-Meteo geocoding, no account needed). */
export async function findPlace(query: string): Promise<Place | null> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name=${encodeURIComponent(query)}`);
  if (!r.ok) throw new Error('Ort konnte nicht gesucht werden');
  const j = await r.json();
  const p = j.results?.[0];
  return p ? { name: [p.name, p.country].filter(Boolean).join(', '), latitude: p.latitude, longitude: p.longitude } : null;
}

let cache: { key: string; at: number; data: Map<string, DayWeather> } | null = null;

/** Daily weather for the saved place: 7 days back, 16 days ahead. Empty map if no place set or offline. */
export async function weatherByDate(): Promise<Map<string, DayWeather>> {
  const place = await getSetting<Place | null>('place', null);
  if (!place) return new Map();
  const key = `${place.latitude},${place.longitude}`;
  if (cache && cache.key === key && Date.now() - cache.at < 30 * 60_000) return cache.data;
  try {
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&past_days=7&forecast_days=16',
    );
    const j = await r.json();
    const data = new Map<string, DayWeather>();
    j.daily.time.forEach((d: string, i: number) =>
      data.set(d, { max: Math.round(j.daily.temperature_2m_max[i]), min: Math.round(j.daily.temperature_2m_min[i]), label: label(j.daily.weather_code[i]) }),
    );
    cache = { key, at: Date.now(), data };
    return data;
  } catch {
    return new Map();
  }
}
