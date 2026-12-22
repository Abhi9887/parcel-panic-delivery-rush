/** Progress + settings persistence. Storage is injected (localStorage or the CrazyGames data module). */

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SaveData {
  version: 1;
  /** highest unlocked level (1-based) */
  unlocked: number;
  stars: number[];
  best: number[];
  endlessBest: number;
  settings: { sound: boolean; music: boolean };
  cosmetics: { truck: number; belt: number };
  seenIntro: number[];
}

export const SAVE_KEY = 'parcel-panic-save';
export const LEVEL_COUNT = 20;

export function defaultSave(): SaveData {
  return {
    version: 1,
    unlocked: 1,
    stars: Array(LEVEL_COUNT).fill(0),
    best: Array(LEVEL_COUNT).fill(0),
    endlessBest: 0,
    settings: { sound: true, music: true },
    cosmetics: { truck: 0, belt: 0 },
    seenIntro: [],
  };
}

const num = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d);

/** Parses stored JSON defensively: corrupt or tampered data falls back to defaults field by field. */
export function parseSave(raw: string | null): SaveData {
  const d = defaultSave();
  if (!raw) return d;
  let o: any;
  try {
    o = JSON.parse(raw);
  } catch {
    return d;
  }
  if (!o || typeof o !== 'object') return d;
  d.unlocked = num(o.unlocked, 1, LEVEL_COUNT, 1);
  for (let i = 0; i < LEVEL_COUNT; i++) {
    d.stars[i] = num(o.stars?.[i], 0, 3, 0);
    d.best[i] = num(o.best?.[i], 0, 1e9, 0);
  }
  d.endlessBest = num(o.endlessBest, 0, 1e9, 0);
  if (o.settings) {
    d.settings.sound = o.settings.sound !== false;
    d.settings.music = o.settings.music !== false;
  }
  d.cosmetics.truck = num(o.cosmetics?.truck, 0, 9, 0);
  d.cosmetics.belt = num(o.cosmetics?.belt, 0, 9, 0);
  if (Array.isArray(o.seenIntro)) d.seenIntro = o.seenIntro.filter((x: unknown) => typeof x === 'number');
  return d;
}

export function loadSave(kv: KV): SaveData {
  try {
    return parseSave(kv.getItem(SAVE_KEY));
  } catch {
    return defaultSave();
  }
}

export function writeSave(kv: KV, data: SaveData): void {
  try {
    kv.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // storage full or blocked (private mode): the game keeps working without persistence
  }
}

/** Records a finished level. Only ever improves stars/best; unlocks the next level on a win. */
export function recordLevel(data: SaveData, levelId: number, stars: number, score: number): { newBest: boolean; unlockedNext: boolean } {
  const i = levelId - 1;
  const newBest = score > data.best[i];
  data.best[i] = Math.max(data.best[i], score);
  data.stars[i] = Math.max(data.stars[i], stars);
  let unlockedNext = false;
  if (stars > 0 && levelId < LEVEL_COUNT && data.unlocked < levelId + 1) {
    data.unlocked = levelId + 1;
    unlockedNext = true;
  }
  return { newBest, unlockedNext };
}

export const totalStars = (d: SaveData): number => d.stars.reduce((a, b) => a + b, 0);

/** Cosmetic unlocks earned with stars. Index 0 is always free. */
export const TRUCK_STYLES = [
  { name: 'Classic', stars: 0 },
  { name: 'Retro Stripe', stars: 12 },
  { name: 'Polka Pop', stars: 30 },
  { name: 'Gold Fleet', stars: 54 },
];
export const BELT_STYLES = [
  { name: 'Charcoal', stars: 0 },
  { name: 'Mint', stars: 20 },
  { name: 'Candy', stars: 40 },
];
