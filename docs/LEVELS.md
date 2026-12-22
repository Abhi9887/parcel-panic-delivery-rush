# Level configuration guide

Levels are data in [src/core/levels.ts](../src/core/levels.ts). A level is a **layout** (the conveyor network) plus a **parcel schedule** and a few settings.

## Layout

The grid runs from `(0,0)` at the top left to `(cols-1, rows-1)`. Put sources on column 0 and trucks on the last column. The dock and truck art extend outside those columns.

```ts
const A: LayoutDef = {
  cols: 10,
  rows: 5,
  nodes: [
    src('S', 0, 2),                 // source: parcels appear here
    jn('J1', 4, 2),                 // junction
    truck('TR', 9, 1, 'red'),       // truck with its colour
    truck('TB', 9, 3, 'blue'),
  ],
  belts: [
    { from: 'S', to: 'J1' },
    { from: 'J1', to: 'TR', via: [{ x: 4, y: 1 }] }, // corner at (4,1)
    { from: 'J1', to: 'TB', via: [{ x: 4, y: 3 }] },
  ],
};
```

Node types:

| type | inputs | outputs | notes |
|---|---|---|---|
| `source` | 0 | exactly 1 | Holds up to 3 waiting parcels. A 4th one jams the dock and costs a life. |
| `junction` | 1+ | 1-3 | With 2+ outputs the player rotates it. A tap cycles through outputs **in the order the belts are listed**, and output 0 is the starting direction. With 1 output it is a passive merge. |
| `scanner` | 1+ | exactly 1 | Reveals mystery parcels. |
| `truck` | 1+ | 0 | Needs `color`: `red` (circle), `blue` (square), `green` (triangle), `yellow` (star) or `purple` (diamond). |

Belts:

- `via` lists the corners. Every segment must be horizontal or vertical.
- `rough: true` makes a striped bumpy belt. Fragile parcels break halfway along it.
- Two belts may join the same pair of nodes if their `via` differs (a shortcut and a detour).
- The network must have no loops, and every node must be reachable from a source.

`validateLayout` / `validateLevel` in [graph.ts](../src/core/graph.ts) check all of the above. They also check that each scheduled parcel can be delivered:

- its colour is reachable from its source,
- a fragile parcel has a route with no bumpy belts,
- a mystery parcel passes a scanner before any player-controlled junction.

## Level entry

```ts
{
  name: 'Heavy Lifting',
  layout: D,
  speed: 2.0,            // belt speed, cells per second
  lives: 3,
  plan: { seed: 8, count: 16, gap: 2.6, kinds: { heavy: 0.3 }, lead: ['heavy'] },
  intro: INTRO.heavy,    // optional card shown the first time
}
```

- `plan` builds a deterministic schedule with `planSpawns`. `count` parcels arrive about `gap` seconds apart (±20% `jitter`). `kinds` gives the chance of each special kind. `lead` forces the first parcels' kinds so a new mechanic shows up at once. The planner swaps in a solvable colour or kind when needed. It also never puts an express parcel right behind a heavy one from the same dock.
- Instead of `plan` you can pass an explicit `spawns: [{ t, source, color, kind }]` list, as level 1 does.
- `tutorial: true` turns on the guided first-level behaviour.

## Checking a new level

`npm test` runs every level through the autopilot ([autopilot.ts](../src/core/autopilot.ts)) and requires all of these:

1. the level validates,
2. a perfect player wins with 0 mistakes,
3. one junction never needs two different settings less than **0.35 s** apart (human reaction margin),
4. the shift lasts 28-70 s.

If a new level fails (3), raise `gap`, lower `speed`, or move the junctions further apart.
