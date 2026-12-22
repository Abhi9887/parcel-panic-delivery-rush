# CrazyGames submission checklist

Based on https://docs.crazygames.com/ (requirements and SDK v3 pages, read 2026-12-22). Monetisation and acceptance are not assumed.

## Launch stage

New games start in **Basic Launch**: limited traffic for 7-21 days, the SDK is optional, and **ads are disabled even if integrated**. **Full Launch** (SDK integration, full QA, monetisation) follows only if CrazyGames selects the game.

This build is ready for Basic Launch and already contains the Full Launch integration. In Basic Launch, `requestAd` returns `adsDisabled` and the game continues at once.

## Technical requirements

- [x] Total size far under 250 MB; file count far under 1500 (`dist/`: `index.html` + 1 JS file).
- [x] Initial download well under 20 MB (about 1.26 MB, 340 KB gzipped). This qualifies for the mobile homepage limit.
- [x] Relative paths only (`base: './'` in `vite.config.ts`).
- [x] Works in Chrome and Edge (tested in Chrome headless; Edge uses the same engine).
- [x] Mouse, keyboard and touch input.
- [x] Landscape and portrait layouts (picked from the window shape, rebuilt on rotation); scales to every iframe size from 800x450 to 1920x1080. Smallest HUD text is 18 px at 1280x720, which is 11.25 px at 800x450 (minimum is 11 px).
- [x] `user-select: none` on body, no page scroll or zoom, no context menu.
- [x] iOS audio resumes inside a touch or click handler (`AudioSystem.unlock`).
- [x] No custom fullscreen button. Escape is not used.
- [x] Fixed-step simulation, consistent at 144/165 Hz.
- [x] English UI.
- [x] No external links, cross-promotion or store links.
- [x] Original procedural art and audio; content suitable for PEGI 12 (in fact all ages).
- [x] No personal data collected; progress is stored locally or in the SDK data module.

## SDK integration (`src/systems/platform.ts`)

- [x] Loads `https://sdk.crazygames.com/crazygames-sdk-v3.js` and awaits `CrazyGames.SDK.init()` before the game starts.
- [x] `game.loadingStart()` / `loadingStop()` around the boot scene.
- [x] `game.gameplayStart()` on level start, resume and next level. `game.gameplayStop()` on pause, level end and menu. Calls are idempotent. Focus loss pauses the game but does not call `gameplayStop` (the platform handles that).
- [x] `game.happytime()` only for a new endless personal best or the first 3-star clear of level 20.
- [x] `game.settings.muteAudio` and `addSettingsChangeListener` are respected; they override the in-game toggles.
- [x] Data module: progress is written to `SDK.data` (and mirrored to localStorage) when the environment is `crazygames`. It is read before any write.
- [x] Midgame ads only at natural breaks: Next shift, Retry or Play again from the results screen. Never during play and never on navigation (Menu, Settings, Level select). All three callbacks are passed. Audio is held only on `adStarted` and released on `adFinished` / `adError`. The game does not continue until one of these fires (8 s safety timeout if `adStarted` never fires).
- [x] No rewarded ads or banners (none needed). Adblock users can play everything.
- [x] Without the SDK (other hosts, offline, `?nosdk`) every call is a no-op and saves use localStorage.

## Before submitting

- [ ] `npm run build`, then zip the **contents** of `dist/` (index.html at the zip root).
- [ ] In the submission form: orientation **both** (or landscape); mobile supported **yes**; "using the Data Module from the CrazyGames SDK" **yes** (Progress Save).
- [ ] Test in the CrazyGames **Preview tool**: check gameplay events in the SDK log, that progress persists, the mute setting, and a midgame ad after finishing a level.
- [ ] Upload covers: 1920x1080 (16:9), 800x1200 (2:3), 800x800 (1:1). No text except the title, no borders, no "Play" badges. See [STORE.md](STORE.md).
- [ ] Optional preview video: 15-20 s, no sound, landscape 1080p and portrait 2:3, starting on a frame that matches the cover.
