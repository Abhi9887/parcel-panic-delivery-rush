# Test results and known limitations

Run on 2026-12-22, Windows 11, Node 24.13, Chrome (headless) through playwright-core.

## Unit tests: `npm test` (46/46 pass)

- **Layout validation**: rejects diagonal belts, loops, missing nodes, bad node degrees, unreachable colours, fragile parcels with no safe route, and unscanned mystery parcels.
- **Routing**: a parcel follows the junction setting at the moment it arrives. A wrong truck costs a life and resets the combo. Toggling cycles through the outputs. Fragile routing avoids bumpy belts.
- **Parcels**: 10 parcels arriving almost at once at a merge are each scored exactly once. Spacing holds on belts and behind heavy parcels. Fragile parcels break, express parcels expire, mystery parcels are revealed at the scanner, a dock overflows, the game is lost on the last life, and snapshot/restore works.
- **Scoring**: the multiplier steps and its cap, express bonus, star thresholds.
- **Campaign**: each of the 20 levels validates, is won by the autopilot with 0 mistakes, needs at least 0.35 s between conflicting switches, and lasts 28-70 s.
- **Endless**: 3 seeds each run for 3 minutes with 0 mistakes and more than 80 deliveries. The difficulty curve rises.
- **Save**: round-trip, never lowers progress, a loss does not unlock, corrupt or hostile data is handled, and storage that throws is handled.

## Browser playtest: `npm run build && npm run test:e2e` (18/18 pass)

```
PASS  boots to main menu
PASS  tutorial pauses the belt and points at the junction
PASS  tapping the junction rotates it and resumes
PASS  first parcel delivered correctly
PASS  pause freezes the simulation
PASS  resume continues the simulation
PASS  winning level 1 saves stars and unlocks level 2  (stars=3 unlocked=2)
PASS  NEXT starts level 2
PASS  progress survives page refresh
PASS  level select opens
PASS  all 20 levels completed in-browser with 0 mistakes
PASS  all levels unlocked + 60 stars after full run  (stars=60)
PASS  endless rewind restores an earlier state
PASS  endless game over records a best score
PASS  touch tap rotates a junction on mobile  (800x450, touch, DPR 2)
PASS  page does not scroll
PASS  level 20 runs near 60 fps (headless desktop)  (fps 52-60, varies with machine load)
PASS  no console errors
```

Screenshots are written to `e2e/screenshots/`.

A separate manual check on `localhost` loaded the real CrazyGames SDK (environment `local`). It initialised, and the loading and gameplay events were logged with no errors.

## Known limitations

- **Orientation**: portrait (720 wide, board turned so parcels flow downwards) and landscape (720 tall) are both supported. The long side stretches from 16:9 to 20:9, so there are no black bars on tall phones. Rotating during a level restarts that level in the new layout.
- **Real device testing**: mobile was tested only by emulation (touch events, 800x450, DPR 2). Frame rate was measured on desktop headless Chrome only. Rendering is light (tile sprites, at most ~40 parcels), but has not been profiled on a low-end phone.
- **Text sharpness**: the canvas is 1280x720 scaled to fit. On very high-DPI screens, text is slightly soft.
- **SDK host detection**: the SDK loads only on `crazygames.*` hosts, `localhost`, or with `?sdk`. Unknown hosts would make the SDK wait 7 s and then throw. If the CrazyGames preview ever serves from another domain, add `?sdk` or extend `shouldLoadSdk()` in `platform.ts`.
- **Midgame ads**: tested only for the no-SDK path, which continues at once. The callback flow follows the docs and has an 8 s safety timeout if `adStarted` never fires, but no real ad was shown.
- **Solvability scope**: the autopilot proves the levels are solvable with perfect information. Human difficulty is approximated by the 0.35 s switch-gap rule.
- **Windows drive-letter casing**: running Vitest from a shell whose working directory is `e:\...` (lowercase) can load Vitest twice and fail with `Cannot read properties of undefined (reading 'config')`. Run it from `E:\...`.
