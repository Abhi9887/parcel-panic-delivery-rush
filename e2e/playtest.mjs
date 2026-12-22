// Automated browser playtest of the production build.
// Usage: npm run build && npm run test:e2e
// Uses an installed Chrome/Edge through playwright-core (no browser download).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';

const PORT = 4179;
const URL = `http://localhost:${PORT}/?nosdk=1`;
const SHOTS = 'e2e/screenshots';
mkdirSync(SHOTS, { recursive: true });

const browserPaths = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = browserPaths.find((p) => existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found; set CHROME_PATH');

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((res, rej) => {
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && res());
  server.on('exit', () => rej(new Error('preview server exited')));
  setTimeout(() => rej(new Error('preview server timeout')), 20000);
});

const results = [];
const check = (name, ok, info = '') => {
  results.push({ name, ok, info });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`);
};

const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];

async function openPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page };
}

const activeScene = (page) => page.evaluate(() => window.__game?.scene.getScenes(true).map((s) => s.scene.key).join(','));
const waitScene = (page, key) => page.waitForFunction((k) => window.__game?.scene.getScenes(true).some((s) => s.scene.key === k && !s.__leaving), key, { timeout: 15000 });

/** Click at game coordinates (1280x720 design space), mapped onto the scaled canvas. */
async function clickGame(page, x, y, touch = false) {
  const box = await page.locator('canvas').boundingBox();
  const px = box.x + (x / 1280) * box.width;
  const py = box.y + (y / 720) * box.height;
  if (touch) await page.touchscreen.tap(px, py);
  else await page.mouse.click(px, py);
}

const game = (page, fn, arg) => page.evaluate(fn, arg);
const gs = `window.__game.scene.getScene('Game')`;

try {
  // ---------- 1. boot + menu ----------
  const { ctx, page } = await openPage();
  await page.goto(URL);
  await waitScene(page, 'Menu');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/01-menu.png` });
  check('boots to main menu', (await activeScene(page)) === 'Menu');

  // ---------- 2. tutorial: first parcel freezes at the junction until tapped ----------
  await clickGame(page, 640, 310); // PLAY
  await waitScene(page, 'Game');
  await page.waitForFunction(() => window.__game.scene.getScene('Game').frozenFor !== null, null, { timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/02-tutorial-freeze.png` });
  check('tutorial pauses the belt and points at the junction', true);
  const j = await game(page, () => {
    const s = window.__game.scene.getScene('Game');
    const n = s.g.nodes.get('J1');
    return { x: s.pos(n.x, n.y).x, y: s.pos(n.x, n.y).y };
  });
  await clickGame(page, j.x, j.y);
  await page.waitForTimeout(300);
  const after = await game(page, () => {
    const s = window.__game.scene.getScene('Game');
    return { frozen: s.frozenFor, j: s.sim.state.junctions.J1 };
  });
  check('tapping the junction rotates it and resumes', after.frozen === null && after.j === 1, JSON.stringify(after));
  // the second (red) parcel reaches the junction next: tutorial asks to switch back
  await page.waitForFunction(() => window.__game.scene.getScene('Game').frozenFor === 2, null, { timeout: 15000 });
  await clickGame(page, j.x, j.y);
  await page.waitForFunction(() => window.__game.scene.getScene('Game').sim.state.delivered >= 1, null, { timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/03-first-delivery.png` });
  check('first parcel delivered correctly', true);

  // ---------- 3. pause / resume ----------
  await page.keyboard.press('p');
  const t0 = await game(page, () => window.__game.scene.getScene('Game').sim.state.t);
  await page.waitForTimeout(700);
  const t1 = await game(page, () => window.__game.scene.getScene('Game').sim.state.t);
  await page.screenshot({ path: `${SHOTS}/04-pause.png` });
  check('pause freezes the simulation', t0 === t1);
  await clickGame(page, 640, 360 - 110); // RESUME
  await page.waitForTimeout(500);
  const t2 = await game(page, () => window.__game.scene.getScene('Game').sim.state.t);
  check('resume continues the simulation', t2 > t1);

  // ---------- 4. finish level 1 with the autopilot, check results + save ----------
  await game(page, () => {
    window.__autoplay = true;
    window.__timeScale = 6;
  });
  await page.waitForFunction(() => (window.__game.scene.getScene('Game').mode === 'over' && window.__game.scene.getScene('Game').layer !== null), null, { timeout: 60000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${SHOTS}/05-victory.png` });
  const save1 = await page.evaluate(() => JSON.parse(localStorage.getItem('parcel-panic-save')));
  check('winning level 1 saves stars and unlocks level 2', save1.stars[0] >= 2 && save1.unlocked === 2, `stars=${save1.stars[0]} unlocked=${save1.unlocked}`);

  // ---------- 5. NEXT button goes to level 2; progress survives refresh ----------
  await clickGame(page, 640, 360 + 105);
  await page.waitForFunction(() => window.__game.scene.getScene('Game')?.level?.id === 2 && window.__game.scene.isActive('Game'), null, { timeout: 15000 });
  check('NEXT starts level 2', true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/06-intro-card.png` });
  await page.reload();
  await waitScene(page, 'Menu');
  const save2 = await page.evaluate(() => JSON.parse(localStorage.getItem('parcel-panic-save')));
  check('progress survives page refresh', save2.unlocked === 2 && save2.stars[0] >= 2);

  // ---------- 6. level select ----------
  await clickGame(page, 640 - 135, 412);
  await waitScene(page, 'LevelSelect');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/07-level-select.png` });
  check('level select opens', true);

  // ---------- 7. every campaign level can be completed in the real game ----------
  const outcomes = [];
  for (let id = 1; id <= 20; id++) {
    await game(page, (lv) => {
      window.__autoplay = true;
      window.__timeScale = 10;
      const g = window.__game;
      g.scene.getScenes(true).forEach((s) => s.scene.key !== 'Game' && s.scene.stop());
      g.scene.start('Game', { level: lv });
    }, id);
    await page.waitForFunction((lv) => {
      const s = window.__game.scene.getScene('Game');
      return s && s.level?.id === lv && window.__game.scene.isActive('Game');
    }, id);
    // dismiss an intro card if present
    await page.waitForTimeout(150);
    await game(page, () => {
      const s = window.__game.scene.getScene('Game');
      if (s.mode === 'intro') {
        s.layer?.destroy();
        s.begin();
      }
    });
    if (id === 10 || id === 19) {
      await game(page, () => (window.__timeScale = 1));
      await page.waitForTimeout(6000);
      await page.screenshot({ path: `${SHOTS}/08-level-${id}.png` });
      await game(page, () => (window.__timeScale = 10));
    }
    await page.waitForFunction(() => (window.__game.scene.getScene('Game').mode === 'over' && window.__game.scene.getScene('Game').layer !== null), null, { timeout: 60000 });
    const r = await game(page, () => {
      const s = window.__game.scene.getScene('Game').sim.state;
      return { result: s.result, mistakes: s.mistakes, score: s.score };
    });
    outcomes.push(r);
  }
  const allWon = outcomes.every((o) => o.result === 'won' && o.mistakes === 0);
  check('all 20 levels completed in-browser with 0 mistakes', allWon, outcomes.filter((o) => o.result !== 'won').length + ' failed');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/09-level-20-done.png` });
  const save3 = await page.evaluate(() => JSON.parse(localStorage.getItem('parcel-panic-save')));
  check('all levels unlocked + 60 stars after full run', save3.unlocked === 20 && save3.stars.every((s) => s === 3), `stars=${save3.stars.reduce((a, b) => a + b, 0)}`);

  // ---------- 8. endless: mistakes, rewind, game over ----------
  await game(page, () => {
    window.__autoplay = false;
    window.__timeScale = 4;
    const g = window.__game;
    g.scene.getScenes(true).forEach((s) => s.scene.key !== 'Game' && s.scene.stop());
    g.scene.start('Game', { endless: true });
  });
  await page.waitForFunction(() => window.__game.scene.getScene('Game')?.endless && window.__game.scene.getScene('Game').sim.state.mistakes >= 1, null, { timeout: 60000 });
  await page.waitForTimeout(300);
  const before = await game(page, () => window.__game.scene.getScene('Game').sim.state.lives);
  await page.keyboard.press('r');
  await page.waitForTimeout(100);
  const rw = await game(page, () => {
    const s = window.__game.scene.getScene('Game');
    return { lives: s.sim.state.lives, left: s.rewindsLeft };
  });
  check('endless rewind restores an earlier state', rw.left === 2 && rw.lives >= before, JSON.stringify({ before, ...rw }));
  await page.screenshot({ path: `${SHOTS}/10-endless.png` });
  await page.waitForFunction(() => (window.__game.scene.getScene('Game').mode === 'over' && window.__game.scene.getScene('Game').layer !== null), null, { timeout: 90000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/11-endless-over.png` });
  const save4 = await page.evaluate(() => JSON.parse(localStorage.getItem('parcel-panic-save')));
  const runScore = await game(page, () => window.__game.scene.getScene('Game').sim.state.score);
  check('endless game over records the best score', save4.endlessBest >= runScore, `best=${save4.endlessBest} run=${runScore}`);
  await ctx.close();

  // ---------- 9. mobile: touch input, small landscape viewport ----------
  const m = await openPage({ viewport: { width: 800, height: 450 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await m.page.goto(URL);
  await waitScene(m.page, 'Menu');
  await m.page.waitForTimeout(300);
  await m.page.screenshot({ path: `${SHOTS}/12-mobile-menu.png` });
  await clickGame(m.page, 640, 310, true);
  await waitScene(m.page, 'Game');
  await m.page.waitForFunction(() => window.__game.scene.getScene('Game').frozenFor !== null, null, { timeout: 15000 });
  const mj = await game(m.page, () => {
    const s = window.__game.scene.getScene('Game');
    const n = s.g.nodes.get('J1');
    return { x: s.pos(n.x, n.y).x, y: s.pos(n.x, n.y).y };
  });
  await clickGame(m.page, mj.x, mj.y, true);
  await m.page.waitForTimeout(300);
  const mt = await game(m.page, () => window.__game.scene.getScene('Game').sim.state.junctions.J1);
  await m.page.screenshot({ path: `${SHOTS}/13-mobile-game.png` });
  check('touch tap rotates a junction on mobile', mt === 1);
  const scrollY = await m.page.evaluate(() => {
    window.scrollTo(0, 500);
    return window.scrollY;
  });
  check('page does not scroll', scrollY === 0);
  await m.ctx.close();

  // ---------- 10. performance: frame time on the busiest level ----------
  const p = await openPage();
  await p.page.goto(URL);
  await waitScene(p.page, 'Menu');
  await game(p.page, () => {
    window.__autoplay = true;
    window.__game.scene.getScene('Menu').scene.start('Game', { level: 20 });
  });
  await p.page.waitForTimeout(800);
  await game(p.page, () => {
    const s = window.__game.scene.getScene('Game');
    if (s.mode === 'intro') {
      s.layer?.destroy();
      s.begin();
    }
  });
  await p.page.waitForTimeout(8000);
  const fps = await game(p.page, () => window.__game.loop.actualFps);
  // headless Chrome renders on the CPU, so allow some noise from machine load
  check('level 20 runs near 60 fps (headless desktop)', fps > 45, `fps=${fps.toFixed(1)}`);
  await p.ctx.close();
} catch (e) {
  check('playtest script ran without exceptions', false, String(e));
} finally {
  check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  await browser.close();
  server.kill();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
