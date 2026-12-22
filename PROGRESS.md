# Progress checklist

## Phase 1: Working prototype (one playable level)
- [x] Vite + TypeScript + Phaser 3 project
- [x] Conveyor graph with validation, fixed-step simulation, junction toggling
- [x] Level 1 playable with tap/click controls
- [x] Verified: unit tests + browser run

## Phase 2: Full routing mechanics, parcel types, difficulty
- [x] Merges with deterministic handling of simultaneous arrivals and per-belt spacing
- [x] Dock queues and overflow (congestion)
- [x] Express (timer ring), heavy (slow, causes jams), fragile (bumpy belts), mystery (scanner)
- [x] Scoring, combo multiplier, lives, no duplicate scoring
- [x] Verified: unit tests for every mechanic

## Phase 3: Campaign, endless, progression, saves
- [x] 20 data-driven levels over 9 layouts, mechanics introduced one at a time
- [x] Stars, level unlocks, cosmetic unlocks (truck paint, belt colours)
- [x] Endless mode: seeded solvable generator, difficulty curve, high score, 3 rewinds
- [x] Save system with defensive parsing; localStorage or the CrazyGames data module
- [x] Verified: autopilot solves all 20 levels and 3 endless seeds; save tests

## Phase 4: Polish, sound, tutorial, responsive UI
- [x] Procedural cartoon art: belts with scrolling chevrons, trucks, docks, scanner, parcels with symbols and badges
- [x] Particles, floating score, combo pops, truck bounce, screen shake, confetti, star reveal
- [x] Procedural SFX + music loop; sound and music toggles
- [x] Interactive tutorial (belt freezes until the junction is tapped); intro cards for new mechanics
- [x] Menu, level select, garage, HUD, pause, victory/defeat with quick restart, fade transitions
- [x] FIT scaling 800x450 to 1920x1080, touch-safe page (no scroll/zoom/select)
- [x] Verified: screenshots reviewed

## Phase 5: Tests, playtesting, performance, CrazyGames
- [x] 46 unit tests (Vitest)
- [x] 18-check Playwright browser playtest including mobile touch emulation and all 20 levels
- [x] 60 fps on the busiest level; 340 KB gzipped build
- [x] CrazyGames SDK v3 adapter: loading, gameplay, happytime, muteAudio, data module, midgame ads at breaks
- [x] Docs: README, level guide, test results, submission checklist, store copy and cover concept

## Open (needs a human or the CrazyGames account)
- [ ] Test on real low-end phones
- [ ] Test in the CrazyGames Preview tool (ads, data module)
- [ ] Produce cover images and an optional preview video
