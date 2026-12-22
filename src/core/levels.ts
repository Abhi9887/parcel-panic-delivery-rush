import { planSpawns, type SpawnPlan } from './spawns';
import type { LayoutDef, LevelDef, NodeDef, SpawnDef } from './types';

// ---------------- layouts (grid coordinates) ----------------
// Sources sit on the left edge, trucks on the right edge. Junction outputs
// are listed in the order a tap cycles through them.

const src = (id: string, x: number, y: number): NodeDef => ({ id, type: 'source', x, y });
const jn = (id: string, x: number, y: number): NodeDef => ({ id, type: 'junction', x, y });
const scan = (id: string, x: number, y: number): NodeDef => ({ id, type: 'scanner', x, y });
const truck = (id: string, x: number, y: number, color: NodeDef['color']): NodeDef => ({ id, type: 'truck', x, y, color });

/** A: one junction, two trucks (tutorial) */
const A: LayoutDef = {
  cols: 10,
  rows: 5,
  nodes: [src('S', 0, 2), jn('J1', 4, 2), truck('TR', 9, 1, 'red'), truck('TB', 9, 3, 'blue')],
  belts: [
    { from: 'S', to: 'J1' },
    { from: 'J1', to: 'TR', via: [{ x: 4, y: 1 }] },
    { from: 'J1', to: 'TB', via: [{ x: 4, y: 3 }] },
  ],
};

/** B: a three-way junction */
const B: LayoutDef = {
  cols: 10,
  rows: 7,
  nodes: [src('S', 0, 3), jn('J1', 4, 3), truck('TR', 9, 1, 'red'), truck('TB', 9, 3, 'blue'), truck('TG', 9, 5, 'green')],
  belts: [
    { from: 'S', to: 'J1' },
    { from: 'J1', to: 'TR', via: [{ x: 4, y: 1 }] },
    { from: 'J1', to: 'TB' },
    { from: 'J1', to: 'TG', via: [{ x: 4, y: 5 }] },
  ],
};

/** C: two junctions in a chain */
const C: LayoutDef = {
  cols: 12,
  rows: 7,
  nodes: [src('S', 0, 3), jn('J1', 3, 3), jn('J2', 7, 3), truck('TR', 11, 1, 'red'), truck('TB', 11, 3, 'blue'), truck('TG', 11, 5, 'green')],
  belts: [
    { from: 'S', to: 'J1' },
    { from: 'J1', to: 'TR', via: [{ x: 3, y: 1 }] },
    { from: 'J1', to: 'J2' },
    { from: 'J2', to: 'TB' },
    { from: 'J2', to: 'TG', via: [{ x: 7, y: 5 }] },
  ],
};

/** D: two docks merge into one sorter */
const D: LayoutDef = {
  cols: 12,
  rows: 7,
  nodes: [src('S1', 0, 1), src('S2', 0, 5), jn('M', 4, 3), jn('J', 7, 3), truck('TR', 11, 1, 'red'), truck('TB', 11, 3, 'blue'), truck('TG', 11, 5, 'green')],
  belts: [
    { from: 'S1', to: 'M', via: [{ x: 4, y: 1 }] },
    { from: 'S2', to: 'M', via: [{ x: 4, y: 5 }] },
    { from: 'M', to: 'J' },
    { from: 'J', to: 'TR', via: [{ x: 7, y: 1 }] },
    { from: 'J', to: 'TB' },
    { from: 'J', to: 'TG', via: [{ x: 7, y: 5 }] },
  ],
};

/** E: binary tree, four trucks */
const E: LayoutDef = {
  cols: 12,
  rows: 9,
  nodes: [
    src('S', 0, 4),
    jn('J1', 3, 4),
    jn('J2', 6, 2),
    jn('J3', 6, 6),
    truck('TR', 11, 1, 'red'),
    truck('TB', 11, 3, 'blue'),
    truck('TG', 11, 5, 'green'),
    truck('TY', 11, 7, 'yellow'),
  ],
  belts: [
    { from: 'S', to: 'J1' },
    { from: 'J1', to: 'J2', via: [{ x: 3, y: 2 }] },
    { from: 'J1', to: 'J3', via: [{ x: 3, y: 6 }] },
    { from: 'J2', to: 'TR', via: [{ x: 6, y: 1 }] },
    { from: 'J2', to: 'TB', via: [{ x: 6, y: 3 }] },
    { from: 'J3', to: 'TG', via: [{ x: 6, y: 5 }] },
    { from: 'J3', to: 'TY', via: [{ x: 6, y: 7 }] },
  ],
};

/** F: bumpy shortcut vs. safe detour */
const F: LayoutDef = {
  cols: 13,
  rows: 7,
  nodes: [src('S', 0, 3), jn('J1', 3, 3), jn('M', 7, 3), jn('J2', 9, 3), truck('TR', 12, 1, 'red'), truck('TB', 12, 3, 'blue'), truck('TG', 12, 5, 'green')],
  belts: [
    { from: 'S', to: 'J1' },
    { from: 'J1', to: 'M', rough: true },
    { from: 'J1', to: 'M', via: [{ x: 3, y: 5 }, { x: 7, y: 5 }] },
    { from: 'M', to: 'J2' },
    { from: 'J2', to: 'TR', via: [{ x: 9, y: 1 }] },
    { from: 'J2', to: 'TB' },
    { from: 'J2', to: 'TG', via: [{ x: 9, y: 5 }] },
  ],
};

/** G: merge, then a scanner before the sorter */
const G: LayoutDef = {
  cols: 12,
  rows: 7,
  nodes: [src('S1', 0, 1), src('S2', 0, 5), jn('M', 3, 3), scan('SC', 5, 3), jn('J', 8, 3), truck('TR', 11, 1, 'red'), truck('TB', 11, 3, 'blue'), truck('TG', 11, 5, 'green')],
  belts: [
    { from: 'S1', to: 'M', via: [{ x: 3, y: 1 }] },
    { from: 'S2', to: 'M', via: [{ x: 3, y: 5 }] },
    { from: 'M', to: 'SC' },
    { from: 'SC', to: 'J' },
    { from: 'J', to: 'TR', via: [{ x: 8, y: 1 }] },
    { from: 'J', to: 'TB' },
    { from: 'J', to: 'TG', via: [{ x: 8, y: 5 }] },
  ],
};

/** I: two docks, private trucks plus a shared middle sorter */
const I: LayoutDef = {
  cols: 13,
  rows: 11,
  nodes: [
    src('S1', 0, 2),
    src('S2', 0, 8),
    jn('J1', 4, 2),
    jn('J2', 4, 8),
    jn('M', 8, 5),
    jn('J3', 10, 5),
    truck('TR', 12, 1, 'red'),
    truck('TB', 12, 3, 'blue'),
    truck('TG', 12, 7, 'green'),
    truck('TY', 12, 9, 'yellow'),
  ],
  belts: [
    { from: 'S1', to: 'J1' },
    { from: 'S2', to: 'J2' },
    { from: 'J1', to: 'TR', via: [{ x: 4, y: 1 }] },
    { from: 'J1', to: 'M', via: [{ x: 4, y: 4 }, { x: 8, y: 4 }] },
    { from: 'J2', to: 'TY', via: [{ x: 4, y: 9 }] },
    { from: 'J2', to: 'M', via: [{ x: 4, y: 6 }, { x: 8, y: 6 }] },
    { from: 'M', to: 'J3' },
    { from: 'J3', to: 'TB', via: [{ x: 10, y: 3 }] },
    { from: 'J3', to: 'TG', via: [{ x: 10, y: 7 }] },
  ],
};

/** H: the big hub – three docks, scanner, bumpy express lane, five trucks */
const H: LayoutDef = {
  cols: 14,
  rows: 11,
  nodes: [
    src('S1', 0, 1),
    src('S2', 0, 5),
    src('S3', 0, 9),
    jn('M', 3, 5),
    scan('SC', 5, 5),
    jn('J1', 7, 5),
    jn('J2', 9, 2),
    jn('J3', 9, 8),
    truck('TR', 13, 1, 'red'),
    truck('TB', 13, 3, 'blue'),
    truck('TG', 13, 5, 'green'),
    truck('TY', 13, 7, 'yellow'),
    truck('TP', 13, 9, 'purple'),
  ],
  belts: [
    { from: 'S1', to: 'M', via: [{ x: 3, y: 1 }] },
    { from: 'S2', to: 'M' },
    { from: 'S3', to: 'M', via: [{ x: 3, y: 9 }] },
    { from: 'M', to: 'SC' },
    { from: 'SC', to: 'J1' },
    { from: 'J1', to: 'J2', via: [{ x: 7, y: 2 }], rough: true },
    { from: 'J1', to: 'TG' },
    { from: 'J1', to: 'J3', via: [{ x: 7, y: 8 }] },
    { from: 'J2', to: 'TR', via: [{ x: 9, y: 1 }] },
    { from: 'J2', to: 'TB', via: [{ x: 9, y: 3 }] },
    { from: 'J3', to: 'TY', via: [{ x: 9, y: 7 }] },
    { from: 'J3', to: 'TP', via: [{ x: 9, y: 9 }] },
  ],
};

export const LAYOUTS = { A, B, C, D, E, F, G, H, I };

// ---------------- levels ----------------

type Def = Omit<LevelDef, 'spawns' | keyof LayoutDef | 'id'> & { layout: LayoutDef; plan?: SpawnPlan; spawns?: SpawnDef[] };

const INTRO = {
  express: { title: 'NEW: Express parcels', text: 'The ring around an express parcel is its timer.\nDeliver it before the ring runs out!', kind: 'express' as const },
  heavy: { title: 'NEW: Heavy parcels', text: 'Heavy crates crawl along and hold up\nthe parcels behind them. Plan ahead!', kind: 'heavy' as const },
  fragile: { title: 'NEW: Fragile parcels', text: 'Striped belts are bumpy. Fragile parcels\nbreak on them - send them the safe way.', kind: 'fragile' as const },
  mystery: { title: 'NEW: Mystery parcels', text: 'Grey "?" parcels show their color\nonly after passing the scanner.', kind: 'mystery' as const },
};

const tutorialSpawns: SpawnDef[] = ['blue', 'red', 'blue', 'red', 'red', 'blue', 'blue', 'red'].map((color, i) => ({
  t: 1 + i * 4.2,
  source: 'S',
  color: color as SpawnDef['color'],
  kind: 'normal',
}));

const DEFS: Def[] = [
  { name: 'First Day', layout: A, speed: 1.5, lives: 3, tutorial: true, spawns: tutorialSpawns },
  { name: 'Three Ways', layout: B, speed: 1.7, lives: 3, plan: { seed: 2, count: 11, gap: 3.2 }, intro: { title: 'Three-way junction', text: 'Some junctions have three exits.\nEach tap turns to the next one.' } },
  { name: 'Chain Reaction', layout: C, speed: 1.8, lives: 3, plan: { seed: 3, count: 13, gap: 3.0 } },
  { name: 'Two Docks', layout: D, speed: 1.9, lives: 3, plan: { seed: 4, count: 15, gap: 2.6 }, intro: { title: 'Merging belts', text: 'Two docks feed one sorter.\nParcels politely wait their turn at merges.' } },
  { name: 'Branching Out', layout: E, speed: 2.0, lives: 3, plan: { seed: 5, count: 17, gap: 2.4 } },
  { name: 'Special Delivery', layout: C, speed: 1.9, lives: 3, plan: { seed: 6, count: 15, gap: 2.6, kinds: { express: 0.35 }, lead: ['express'] }, intro: INTRO.express },
  { name: 'Rush Hour', layout: E, speed: 2.1, lives: 3, plan: { seed: 7, count: 19, gap: 2.2, kinds: { express: 0.3 } } },
  { name: 'Heavy Lifting', layout: D, speed: 2.0, lives: 3, plan: { seed: 8, count: 16, gap: 2.6, kinds: { heavy: 0.3 }, lead: ['heavy'] }, intro: INTRO.heavy },
  { name: 'Traffic Jam', layout: E, speed: 2.2, lives: 3, plan: { seed: 9, count: 20, gap: 2.1, kinds: { heavy: 0.2, express: 0.2 } } },
  { name: 'Handle With Care', layout: F, speed: 2.0, lives: 3, plan: { seed: 10, count: 16, gap: 2.6, kinds: { fragile: 0.35 }, lead: ['fragile'] }, intro: INTRO.fragile },
  { name: 'Bumpy Ride', layout: F, speed: 2.2, lives: 3, plan: { seed: 11, count: 20, gap: 2.2, kinds: { fragile: 0.25, heavy: 0.15, express: 0.15 } } },
  { name: 'What Is In The Box', layout: G, speed: 2.0, lives: 3, plan: { seed: 12, count: 16, gap: 2.6, kinds: { mystery: 0.35 }, lead: ['mystery'] }, intro: INTRO.mystery },
  { name: 'Scan and Dash', layout: G, speed: 2.2, lives: 3, plan: { seed: 13, count: 20, gap: 2.2, kinds: { mystery: 0.25, express: 0.2 } } },
  { name: 'Full Sort', layout: E, speed: 2.4, lives: 3, plan: { seed: 14, count: 22, gap: 1.9, kinds: { express: 0.15, heavy: 0.15 } } },
  { name: 'Crossroads', layout: I, speed: 2.2, lives: 3, plan: { seed: 15, count: 20, gap: 2.2 }, intro: { title: 'Shared sorter', text: 'Each dock has its own truck, and both\nshare the sorter in the middle.' } },
  { name: 'Double Shift', layout: I, speed: 2.4, lives: 3, plan: { seed: 16, count: 24, gap: 1.9, kinds: { express: 0.2, heavy: 0.15 } } },
  { name: 'Careful Chaos', layout: F, speed: 2.5, lives: 3, plan: { seed: 17, count: 24, gap: 1.8, kinds: { fragile: 0.25, heavy: 0.15, express: 0.15 } } },
  { name: 'The Hub', layout: H, speed: 2.3, lives: 3, plan: { seed: 18, count: 22, gap: 2.0, kinds: { express: 0.15 } }, intro: { title: 'The Hub', text: 'Three docks, five trucks, one big sorter.\nTake a breath - you have got this!' } },
  { name: 'Night Shift', layout: H, speed: 2.4, lives: 3, plan: { seed: 19, count: 26, gap: 1.8, kinds: { heavy: 0.15, mystery: 0.2, fragile: 0.15 } } },
  { name: 'Holiday Peak', layout: H, speed: 2.6, lives: 3, plan: { seed: 20, count: 30, gap: 1.6, kinds: { express: 0.15, heavy: 0.12, fragile: 0.12, mystery: 0.15 } } },
];

export const LEVELS: LevelDef[] = DEFS.map((d, i) => {
  const { layout, plan, spawns, ...rest } = d;
  return { ...layout, ...rest, id: i + 1, spawns: spawns ?? planSpawns(layout, plan!) };
});

/** Endless mode plays on the hub with generated parcels. */
export const ENDLESS_LEVEL: LevelDef = { ...H, id: 0, name: 'Endless', speed: 1.8, lives: 3, spawns: [] };
