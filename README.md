# Parcel Panic: Delivery Rush

A colourful puzzle arcade game for the browser. Parcels ride conveyor belts through a busy warehouse. Tap junctions to steer each parcel into the truck with the same colour and symbol.

Built with Phaser 3, TypeScript and Vite. All art and audio are generated in code, so there are no asset files. The production build is one JS file of about 340 KB gzipped.

## Setup

```bash
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ locally
npm test           # unit tests (Vitest)
npm run test:e2e   # browser playtest of dist/ (run `npm run build` first)
```

`dist/` uses only relative paths. It runs from any static host, a sub-folder, or the CrazyGames uploader.

The browser playtest uses `playwright-core` with an installed Chrome or Edge, so it downloads no browser. If neither is found, set `CHROME_PATH`.

## How to play

| Action | Desktop | Touch |
|---|---|---|
| Rotate a junction | Click it, or press its number key (1-9) | Tap it |
| Pause / resume | Pause button or `P` | Pause button |
| Rewind 3 s (Endless only, 3 uses) | Rewind button or `R` | Rewind button |

- Each parcel must reach the truck with the same colour and symbol. Symbols mean colour is never the only cue.
- A parcel takes the direction the junction arrow points to when the parcel reaches it.
- Correct deliveries build a combo. Every 3 in a row adds x0.5, up to x4.
- A wrong truck, a broken parcel, an expired express parcel or a jammed dock costs a life and resets the combo.
- Stars: 3 for a flawless shift, 2 for one mistake, 1 for finishing.

Special parcels (introduced one at a time):

- **Express** (lightning badge, ring timer): deliver it before the ring runs out.
- **Heavy** (metal bands): moves at 55% speed and holds up the parcels behind it.
- **Fragile** (red/white tape): breaks on striped bumpy belts. Send it the safe way.
- **Mystery** (grey "?"): shows its colour at the scanner.

Escape is never used as a key: on CrazyGames it exits fullscreen.

## Modes

- **Campaign**: 20 handcrafted shifts of about 30-60 s each. Level 1 is an interactive tutorial. It stops the belt and points at the junction until the player taps it. Stars unlock levels, truck paint jobs and belt colours (Garage).
- **Endless**: played on the hub layout. Parcels are generated randomly but are always solvable. Speed and spawn rate rise over time, and new parcel types appear at 25, 50, 80 and 110 s. You get 3 rewinds per run. Your personal best is saved.

## Project structure

```
src/
  core/            pure game logic, no Phaser (unit-tested)
    types.ts       data types for layouts, levels, parcels
    graph.ts       conveyor graph: validation, routing distances, belt geometry
    sim.ts         fixed-step simulation: spawning, movement, spacing, merges,
                   scoring, lives, express/fragile/heavy/mystery, endless generator
    scoring.ts     points, combo multiplier, stars
    spawns.ts      deterministic, solvable parcel schedules for levels
    levels.ts      layouts + 20 level definitions + endless config
    autopilot.ts   perfect-play bot used to prove levels are solvable
    rng.ts         seeded PRNG (snapshot-friendly)
  systems/
    save.ts        save data: defensive parsing, never-decreasing progress
    audio.ts       procedural Web Audio SFX + music, pause/ad holds
    platform.ts    CrazyGames SDK v3 adapter with local fallback
  render/          procedural textures, theme, buttons/panels, trucks/parcels/docks
  scenes/          Boot, Menu, LevelSelect, Game (HUD, pause, results, tutorial)
  services.ts      shared platform/audio/save instances
tests/             Vitest unit tests
e2e/playtest.mjs   Playwright browser playtest + screenshots
docs/              level guide, test results, CrazyGames checklist, store copy
```

The simulation runs at a fixed 60 Hz step, so behaviour is the same at 60, 144 or 165 Hz. All state is plain JSON, which is how rewind takes snapshots.

## URL flags

- `?nosdk`: never load the CrazyGames SDK (used by the automated tests).
- `?sdk` or `?useLocalSdk=true`: force-load the SDK on any host.

See [docs/LEVELS.md](docs/LEVELS.md), [docs/TESTING.md](docs/TESTING.md), [docs/CRAZYGAMES.md](docs/CRAZYGAMES.md) and [docs/STORE.md](docs/STORE.md).
