import Phaser from 'phaser';
import { autopilot } from '../core/autopilot';
import { buildGraph, pointOnBelt, type Graph } from '../core/graph';
import { ENDLESS_LEVEL, LEVELS } from '../core/levels';
import { multiplier, starsFor } from '../core/scoring';
import { Sim, STEP, wantedExit, type SimEvent, type SimState } from '../core/sim';
import type { LevelDef } from '../core/types';
import { createDock, createParcel, createTruck, revealParcel, type ParcelView } from '../render/pieces';
import { BELT_STYLES, COLOR_HEX, H, PORTRAIT, textStyle, UI, W } from '../render/theme';
import { button, drawFloor, fadeIn, goto, panel } from '../render/ui';
import { services } from '../services';
import { LEVEL_COUNT, recordLevel } from '../systems/save';

interface GameData {
  level?: number;
  endless?: boolean;
}

type Mode = 'intro' | 'playing' | 'paused' | 'over';

const REWINDS = 3;
const REWIND_BACK = 3; // seconds
const MAX_STEPS_PER_FRAME = 8;

interface JunctionView {
  arrow: Phaser.GameObjects.Image;
  angles: number[];
  outs: number[];
}

export class GameScene extends Phaser.Scene {
  private level!: LevelDef;
  private g!: Graph;
  private sim!: Sim;
  private endless = false;
  private mode: Mode = 'intro';
  private acc = 0;
  private cell = 64;
  private ox = 0;
  private oy = 0;

  private parcels = new Map<number, ParcelView>();
  private junctions = new Map<string, JunctionView>();
  private beltTiles: { tile: Phaser.GameObjects.TileSprite; belt: number }[] = [];
  private trucks = new Map<string, Phaser.GameObjects.Container>();
  private docks = new Map<string, Phaser.GameObjects.Arc[]>();
  private fx!: Phaser.GameObjects.Graphics;

  private scoreText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private leftText!: Phaser.GameObjects.Text;
  private hearts: Phaser.GameObjects.Image[] = [];
  private rewindBtn: ReturnType<typeof button> | null = null;
  private layer: Phaser.GameObjects.Container | null = null;

  private history: SimState[] = [];
  private historyClock = 0;
  private rewindsLeft = REWINDS;

  // tutorial
  private tutorialText: Phaser.GameObjects.Text | null = null;
  private hand: Phaser.GameObjects.Image | null = null;
  private frozenFor: number | null = null;
  private guided = new Set<number>();

  constructor() {
    super('Game');
  }

  init(data: GameData): void {
    this.endless = !!data.endless;
    this.level = this.endless ? ENDLESS_LEVEL : LEVELS[Math.max(0, Math.min(LEVEL_COUNT - 1, (data.level ?? 1) - 1))];
    this.mode = 'intro';
    this.acc = 0;
    this.parcels = new Map();
    this.junctions = new Map();
    this.beltTiles = [];
    this.trucks = new Map();
    this.docks = new Map();
    this.hearts = [];
    this.history = [];
    this.historyClock = 0;
    this.rewindsLeft = REWINDS;
    this.rewindBtn = null;
    this.layer = null;
    this.tutorialText = null;
    this.hand = null;
    this.frozenFor = null;
    this.guided = new Set();
  }

  create(): void {
    fadeIn(this);
    this.g = buildGraph(this.level);
    this.sim = new Sim(this.g, this.level, this.endless ? { endlessSeed: (Date.now() & 0xffff) + 1 } : {});
    drawFloor(this, W, H);
    this.layoutBoard();
    this.buildBoard();
    this.buildHud();
    this.fx = this.add.graphics().setDepth(900);

    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.onKey(e));
    const onHidden = () => this.mode === 'playing' && this.pause(true);
    this.game.events.on(Phaser.Core.Events.BLUR, onHidden);
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, onHidden);
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
    });

    const intro = this.level.intro;
    if (intro && !services.save.seenIntro.includes(this.level.id)) this.showIntro();
    else this.begin();
  }

  // ---------------- layout ----------------

  /** Data for restarting this scene after a device rotation. */
  restartData(): GameData {
    return this.endless ? { endless: true } : { level: this.level.id };
  }

  private get hudH(): number {
    return PORTRAIT ? 132 : 84;
  }

  private layoutBoard(): void {
    const l = this.level;
    // along the flow: dock (0.65 cell) before column 0, truck body (1.45 cells) after the last column
    const along = l.cols - 1 + 0.65 + 1.45;
    const top = this.hudH;
    if (PORTRAIT) {
      // transposed: parcels flow top to bottom, rows run left to right
      const bottom = 90; // room for tutorial text / rewind button
      this.cell = Math.min(96, (W - 24) / l.rows, (H - top - bottom) / along);
      const c = this.cell;
      this.ox = W / 2 - (l.rows * c) / 2 + 0.5 * c;
      this.oy = top + (H - top - bottom - along * c) / 2 + 0.65 * c;
    } else {
      this.cell = Math.min(96, (W - 40) / along, (H - top - 22) / l.rows);
      const c = this.cell;
      this.ox = W / 2 - (along * c) / 2 + 0.65 * c;
      this.oy = top + (H - top - l.rows * c) / 2 + 0.5 * c;
    }
  }

  /** Grid to screen. In portrait the board is transposed (grid x runs down the screen). */
  pos(gx: number, gy: number): { x: number; y: number } {
    return PORTRAIT ? { x: this.ox + gy * this.cell, y: this.oy + gx * this.cell } : { x: this.ox + gx * this.cell, y: this.oy + gy * this.cell };
  }

  private screenAngle(a: { x: number; y: number }, z: { x: number; y: number }): number {
    const p = this.pos(a.x, a.y);
    const q = this.pos(z.x, z.y);
    return Math.atan2(q.y - p.y, q.x - p.x);
  }

  private buildBoard(): void {
    const c = this.cell;
    const bw = c * 0.62;
    const style = BELT_STYLES[services.save.cosmetics.belt] ?? BELT_STYLES[0];
    const under = this.add.graphics().setDepth(1);
    // belts: 2.5D side face, rails, then a scrolling chevron surface per straight segment
    for (const b of this.g.belts) {
      for (let i = 1; i < b.pts.length; i++) {
        const a = b.pts[i - 1];
        const z = b.pts[i];
        const p = this.pos(a.x, a.y);
        const q = this.pos(z.x, z.y);
        const x1 = Math.min(p.x, q.x) - bw / 2;
        const y1 = Math.min(p.y, q.y) - bw / 2;
        const w = Math.abs(q.x - p.x) + bw;
        const h = Math.abs(q.y - p.y) + bw;
        under.fillStyle(UI.ink, 0.45).fillRoundedRect(x1 - 4, y1 + 4, w + 8, h + 8, 8);
        under.fillStyle(b.rough ? 0xffc53d : style.rail).fillRoundedRect(x1 - 5, y1 - 5, w + 10, h + 10, 8);
        under.lineStyle(3, UI.ink).strokeRoundedRect(x1 - 5, y1 - 5, w + 10, h + 10, 8);
      }
    }
    for (const b of this.g.belts) {
      for (let i = 1; i < b.pts.length; i++) {
        const a = b.pts[i - 1];
        const z = b.pts[i];
        const len = Math.abs(z.x - a.x + (z.y - a.y)) * c;
        const ang = this.screenAngle(a, z);
        const p = this.pos(a.x, a.y);
        const q = this.pos(z.x, z.y);
        const t = this.add
          .tileSprite((p.x + q.x) / 2, (p.y + q.y) / 2, len + bw, bw, b.rough ? 'beltRough' : `belt${services.save.cosmetics.belt}`)
          .setRotation(ang)
          .setTileScale(bw / 32)
          .setDepth(2);
        this.beltTiles.push({ tile: t, belt: b.id });
      }
    }

    let key = 1;
    for (const n of this.g.nodes.values()) {
      const { x, y } = this.pos(n.x, n.y);
      // art is drawn for left-to-right flow; in portrait it is turned to flow downwards
      const rot = PORTRAIT ? Math.PI / 2 : 0;
      if (n.type === 'junction') {
        if (n.outs.length > 1) {
          this.add.image(x, y, 'turntable').setDisplaySize(c * 0.98, c * 0.98).setDepth(3);
          const angles = n.outs.map((bid) => {
            const p = this.g.belts[bid].pts;
            return this.screenAngle(p[0], p[1]);
          });
          const arrow = this.add.image(x, y, 'arrow').setDisplaySize(c * 0.86, c * 0.86).setDepth(4).setRotation(angles[0]);
          this.junctions.set(n.id, { arrow, angles, outs: n.outs });
          const myKey = key++;
          this.add.text(x + c * 0.36, y - c * 0.4, String(myKey), textStyle(18)).setOrigin(0.5).setDepth(5);
          const hit = this.add.circle(x, y, Math.max(c * 0.72, 34), 0xffffff, 0.001).setDepth(50).setInteractive({ useHandCursor: true });
          hit.on('pointerdown', () => this.tapJunction(n.id));
          this.junctions.get(n.id)!.arrow.setData('key', myKey);
        } else {
          this.add.circle(x, y, c * 0.33, 0x8d7fa3).setStrokeStyle(3, UI.ink).setDepth(3);
        }
      } else if (n.type === 'scanner') {
        const gfx = this.add.graphics({ x, y }).setDepth(30).setRotation(rot);
        const u = c / 100;
        gfx.fillStyle(UI.ink).fillRoundedRect(-44 * u, -52 * u, 14 * u, 84 * u, 5 * u).fillRoundedRect(30 * u, -52 * u, 14 * u, 84 * u, 5 * u);
        gfx.fillStyle(0x6fd3ff).fillRoundedRect(-48 * u, -62 * u, 96 * u, 22 * u, 8 * u);
        gfx.lineStyle(3 * u, UI.ink).strokeRoundedRect(-48 * u, -62 * u, 96 * u, 22 * u, 8 * u);
        const beam = PORTRAIT ? this.add.rectangle(x + 6 * u, y, 70 * u, 6 * u, 0x6fd3ff, 0.7) : this.add.rectangle(x, y - 6 * u, 6 * u, 70 * u, 0x6fd3ff, 0.7);
        beam.setDepth(29);
        this.tweens.add({ targets: beam, alpha: 0.2, duration: 300, yoyo: true, repeat: -1 });
        this.add.text(PORTRAIT ? x + 51 * u : x, PORTRAIT ? y : y - 51 * u, 'SCAN', textStyle(18)).setOrigin(0.5).setDepth(31);
      } else if (n.type === 'truck') {
        const t = createTruck(this, n.color!, c, services.save.cosmetics.truck).setPosition(x, y).setRotation(rot).setDepth(20 + y / 100);
        t.getData('plate').setRotation(-rot);
        this.trucks.set(n.id, t);
      } else if (n.type === 'source') {
        const d = createDock(this, c);
        d.c.setPosition(x, y).setRotation(rot).setDepth(25);
        this.docks.set(n.id, d.lights);
      }
    }
    this.refreshJunctions(true);
  }

  private buildHud(): void {
    const bar = this.add.graphics().setDepth(1000);
    const hh = this.hudH;
    bar.fillStyle(UI.ink, 0.92).fillRect(0, 0, W, hh - 10);
    bar.fillStyle(UI.accent).fillRect(0, hh - 14, W, 6);
    const d = 1001;
    const title = this.endless ? 'ENDLESS SHIFT' : `LEVEL ${this.level.id}: ${this.level.name.toUpperCase()}`;
    this.add.text(24, 10, 'SCORE', textStyle(18, UI.goldCss)).setDepth(d);
    this.scoreText = this.add.text(24, 30, '0', textStyle(34)).setDepth(d);
    button(this, W - 70, 37, 'II', () => this.pause(false), { w: 86, h: 52, size: 28, color: 0x3f8cff }).setDepth(d);
    if (PORTRAIT) {
      // two rows: score / timer / pause, then level name / parcels left / lives
      this.timerText = this.add.text(W / 2, 40, '', textStyle(36)).setOrigin(0.5).setDepth(d);
      this.add.text(24, 92, title, textStyle(18, UI.goldCss)).setOrigin(0, 0.5).setDepth(d);
      this.leftText = this.add.text(W - 170, 92, '', textStyle(18)).setOrigin(1, 0.5).setDepth(d);
      for (let i = 0; i < this.level.lives; i++) this.hearts.push(this.add.image(W - 130 + i * 44, 92, 'heart').setDepth(d));
      this.comboText = this.add.text(W / 2, hh + 24, '', textStyle(28, UI.goldCss)).setOrigin(0.5).setDepth(d);
    } else {
      this.comboText = this.add.text(250, 38, '', textStyle(30, UI.goldCss)).setOrigin(0, 0.5).setDepth(d);
      this.add.text(W / 2, 12, title, textStyle(18, UI.goldCss)).setOrigin(0.5, 0).setDepth(d);
      this.timerText = this.add.text(W / 2, 46, '', textStyle(32)).setOrigin(0.5).setDepth(d);
      this.leftText = this.add.text(W / 2 + 90, 46, '', textStyle(18)).setOrigin(0, 0.5).setDepth(d);
      for (let i = 0; i < this.level.lives; i++) this.hearts.push(this.add.image(W - 290 + i * 44, 38, 'heart').setDepth(d));
    }
    if (this.endless) {
      this.rewindBtn = button(this, 120, H - 40, '', () => this.rewind(), { w: 210, h: 54, size: 22, color: 0xa066f0 }).setDepth(d);
      this.updateRewindLabel();
    }
    this.updateHud();
  }

  // ---------------- flow ----------------

  private showIntro(): void {
    const intro = this.level.intro!;
    const layer = this.add.container(0, 0).setDepth(2000);
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.5).setInteractive());
    layer.add(panel(this, W / 2, H / 2, 640, 360));
    layer.add(this.add.text(W / 2, H / 2 - 128, intro.title, textStyle(40, UI.goldCss)).setOrigin(0.5));
    if (intro.kind) {
      const p = createParcel(this, 'blue', intro.kind, intro.kind !== 'mystery', 84).setPosition(W / 2, H / 2 - 44);
      if (intro.kind === 'express') layer.add(this.add.image(W / 2, H / 2 - 44, 'ring').setTint(UI.good).setScale(1.25));
      layer.add(p);
      this.tweens.add({ targets: p, y: H / 2 - 52, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    layer.add(this.add.text(W / 2, H / 2 + (intro.kind ? 44 : 0), intro.text, textStyle(24, UI.inkCss, { stroke: UI.creamCss, strokeThickness: 0, lineSpacing: 6 })).setOrigin(0.5));
    layer.add(
      button(this, W / 2, H / 2 + 128, 'GOT IT!', () => {
        services.save.seenIntro.push(this.level.id);
        services.persist();
        layer.destroy();
        this.begin();
      }, { color: UI.good }),
    );
    this.layer = layer;
  }

  private begin(): void {
    this.layer = null;
    this.mode = 'playing';
    services.platform.gameplayStart();
    services.audio.startMusic();
    if (this.level.tutorial) this.say('Match each parcel to the truck with the same color and symbol!');
  }

  private pause(auto: boolean): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    // the platform handles focus loss itself, so only report real pauses
    if (!auto) services.platform.gameplayStop();
    services.audio.stopMusic();
    const save = services.save;
    const layer = this.add.container(0, 0).setDepth(2000);
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55).setInteractive());
    layer.add(panel(this, W / 2, H / 2, 460, 520));
    layer.add(this.add.text(W / 2, H / 2 - 200, 'PAUSED', textStyle(48, UI.goldCss)).setOrigin(0.5));
    layer.add(button(this, W / 2, H / 2 - 110, 'RESUME', () => this.resume(), { w: 300, color: UI.good }));
    layer.add(button(this, W / 2, H / 2 - 25, 'RESTART', () => this.restart(false), { w: 300 }));
    const sfx = button(this, W / 2 - 80, H / 2 + 60, save.settings.sound ? 'SFX: ON' : 'SFX: OFF', () => {
      save.settings.sound = !save.settings.sound;
      services.persist();
      services.applyAudioSettings();
      sfx.setLabel(save.settings.sound ? 'SFX: ON' : 'SFX: OFF');
    }, { w: 145, h: 56, size: 20, color: 0x3f8cff });
    const mus = button(this, W / 2 + 80, H / 2 + 60, save.settings.music ? 'MUSIC: ON' : 'MUSIC: OFF', () => {
      save.settings.music = !save.settings.music;
      services.persist();
      services.applyAudioSettings();
      mus.setLabel(save.settings.music ? 'MUSIC: ON' : 'MUSIC: OFF');
    }, { w: 145, h: 56, size: 20, color: 0x3f8cff });
    layer.add([sfx, mus]);
    layer.add(button(this, W / 2, H / 2 + 150, 'MAIN MENU', () => goto(this, 'Menu'), { w: 300, color: 0xa066f0 }));
    this.layer = layer;
  }

  private resume(): void {
    if (this.mode !== 'paused') return;
    this.layer?.destroy();
    this.layer = null;
    this.mode = 'playing';
    this.acc = 0;
    services.platform.gameplayStart();
    services.audio.startMusic();
  }

  /** Restart / next level. `afterShift` = natural break, where a midgame ad may play. */
  private async restart(afterShift: boolean, data?: GameData): Promise<void> {
    if ((this as any).__restarting) return;
    (this as any).__restarting = true;
    this.input.enabled = false;
    services.platform.gameplayStop();
    if (afterShift) await services.platform.midgameAd();
    (this as any).__restarting = false;
    goto(this, 'Game', data ?? (this.endless ? { endless: true } : { level: this.level.id }));
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'p' || e.key === 'P') {
      if (this.mode === 'playing') this.pause(false);
      else if (this.mode === 'paused') this.resume();
      return;
    }
    if ((e.key === 'r' || e.key === 'R') && this.endless) return this.rewind();
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9) {
      for (const [id, v] of this.junctions) if (v.arrow.getData('key') === n) this.tapJunction(id);
    }
  }

  private tapJunction(id: string): void {
    if (this.mode !== 'playing') return;
    services.audio.unlock();
    if (this.sim.toggle(id)) {
      services.audio.play('switch');
      this.processEvents();
    }
  }

  // ---------------- main loop ----------------

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.1);
    if (this.mode === 'playing') {
      this.tutorialCheck();
      if (this.frozenFor === null) {
        // test hooks used by the automated browser playtest (e2e/playtest.mjs)
        const dbg = window as unknown as { __autoplay?: boolean; __timeScale?: number };
        const scale = dbg.__timeScale ?? 1;
        this.acc += dt * scale;
        let n = 0;
        while (this.acc >= STEP && n++ < MAX_STEPS_PER_FRAME * scale && this.sim.state.result === 'playing') {
          if (dbg.__autoplay) autopilot(this.sim);
          this.sim.step(STEP);
          this.acc -= STEP;
          if (this.endless) this.recordHistory();
        }
        if (n >= MAX_STEPS_PER_FRAME * scale) this.acc = 0;
        this.processEvents();
      }
      // belts scroll only while the line runs
      const speedPx = this.sim.state.speed * this.cell * (this.frozenFor === null ? 1 : 0);
      for (const bt of this.beltTiles) bt.tile.tilePositionX -= (speedPx * dt) / bt.tile.tileScaleX;
    }
    this.syncParcels();
    this.drawFx();
    this.updateHud();
  }

  private recordHistory(): void {
    this.historyClock += STEP;
    if (this.historyClock >= 0.25) {
      this.historyClock = 0;
      this.history.push(this.sim.snapshot());
      if (this.history.length > 24) this.history.shift();
    }
  }

  private rewind(): void {
    if (!this.endless || this.mode !== 'playing' || this.rewindsLeft <= 0 || this.history.length < 2) return;
    const back = Math.min(this.history.length - 1, Math.round(REWIND_BACK / 0.25));
    const snap = this.history[this.history.length - 1 - back];
    this.history.length = this.history.length - back;
    this.sim.restore(snap);
    this.sim.takeEvents();
    this.rewindsLeft--;
    this.updateRewindLabel();
    // views are re-created from the restored state
    for (const v of this.parcels.values()) v.destroy();
    this.parcels.clear();
    this.refreshJunctions(true);
    services.audio.play('rewind');
    this.cameras.main.flash(250, 160, 102, 240);
    this.floatText(W / 2, H / 2, `REWIND! (${REWIND_BACK}s)`, '#c9a7ff', 40);
  }

  private updateRewindLabel(): void {
    this.rewindBtn?.setLabel(`⟲ REWIND (${this.rewindsLeft})`);
    this.rewindBtn?.setAlpha(this.rewindsLeft > 0 ? 1 : 0.5);
  }

  private processEvents(): void {
    for (const e of this.sim.takeEvents()) this.onEvent(e);
  }

  private onEvent(e: SimEvent): void {
    switch (e.type) {
      case 'switch':
        this.refreshJunctions(false);
        break;
      case 'spawn':
        services.audio.play('spawn');
        break;
      case 'scan': {
        const v = this.parcels.get(e.id);
        const p = this.sim.state.parcels.find((q) => q.id === e.id);
        if (v && p) revealParcel(this, v, p.color);
        services.audio.play('scan');
        break;
      }
      case 'deliver': {
        const t = this.trucks.get(e.truck)!;
        this.flyInto(e.id, t);
        this.tweens.add({ targets: t, scaleY: 1.08, scaleX: 0.95, duration: 90, yoyo: true, ease: 'Quad.Out' });
        this.burst(t.x - this.cell * 0.2, t.y, COLOR_HEX[e.color], 14);
        this.floatText(t.x + this.cell * 0.5, t.y - this.cell * 0.6, `+${e.points}`, '#ffffff', 28);
        services.audio.play('deliver', Math.min(12, e.combo));
        if (e.combo >= 3 && e.combo % 3 === 0) {
          services.audio.play('combo');
          this.floatText(W / 2, this.hudH + 60, `COMBO x${multiplier(e.combo)}!`, '#ffd166', 46);
        }
        if (this.level.tutorial && this.sim.state.delivered === 1) this.say('Delivered! Keep steering every parcel. Streaks build a combo!', 4000);
        break;
      }
      case 'mistake':
        this.onMistake(e);
        break;
      case 'end':
        this.time.delayedCall(e.result === 'won' ? 600 : 900, () => this.finish(e.result));
        this.mode = 'over';
        services.platform.gameplayStop();
        break;
      case 'pass':
        break;
    }
  }

  private onMistake(e: Extract<SimEvent, { type: 'mistake' }>): void {
    const { x, y } = this.pos(e.x, e.y);
    const label = { wrong: 'WRONG TRUCK!', broken: 'BROKEN!', expired: 'TOO LATE!', overflow: 'DOCK JAMMED!' }[e.reason];
    if (e.reason === 'wrong' && e.truck) {
      const t = this.trucks.get(e.truck)!;
      this.flyInto(e.id!, t);
      this.tweens.add({ targets: t, x: t.x + 6, duration: 50, yoyo: true, repeat: 3 });
    } else if (e.id !== null) {
      const v = this.parcels.get(e.id);
      if (v) {
        this.parcels.delete(e.id);
        this.tweens.add({ targets: v, scale: 0, alpha: 0, angle: 90, duration: 300, onComplete: () => v.destroy() });
      }
    }
    if (e.reason === 'broken') this.burst(x, y, COLOR_HEX[e.color ?? 'red'], 18, 'shard');
    else this.burst(x, y, 0x6d5f82, 10);
    this.floatText(x, y - this.cell * 0.5, label, '#ff8b8b', 30);
    services.audio.play(e.reason === 'broken' ? 'break' : 'wrong');
    this.cameras.main.shake(180, 0.006);
    const h = this.hearts[this.sim.state.lives];
    if (h) this.tweens.add({ targets: h, scale: 1.6, duration: 120, yoyo: true, onComplete: () => h.setTexture('heart-empty') });
    if (this.endless && this.rewindsLeft > 0 && this.rewindBtn && this.sim.state.result === 'playing') {
      this.tweens.add({ targets: this.rewindBtn, scale: 1.15, duration: 160, yoyo: true, repeat: 2 });
    }
  }

  /** Detach the parcel view and animate it into a truck's back door. */
  private flyInto(id: number, t: Phaser.GameObjects.Container): void {
    const v = this.parcels.get(id);
    if (!v) return;
    this.parcels.delete(id);
    this.tweens.add({ targets: v, x: t.x, y: t.y, scale: 0.2, alpha: 0.4, duration: 160, ease: 'Quad.In', onComplete: () => v.destroy() });
  }

  private burst(x: number, y: number, tint: number, count: number, key = 'spark'): void {
    const em = this.add.particles(x, y, key, {
      speed: { min: 80, max: 260 },
      angle: { min: 200, max: 340 },
      gravityY: 500,
      lifespan: 650,
      scale: { start: 0.8, end: 0 },
      rotate: { min: 0, max: 360 },
      tint,
      emitting: false,
    });
    em.setDepth(950);
    em.explode(count);
    this.time.delayedCall(900, () => em.destroy());
  }

  private floatText(x: number, y: number, text: string, color: string, size: number): void {
    const t = this.add.text(x, y, text, textStyle(size, color)).setOrigin(0.5).setDepth(1500);
    this.tweens.add({ targets: t, y: y - 50, alpha: 0, duration: 1000, ease: 'Quad.Out', onComplete: () => t.destroy() });
    this.tweens.add({ targets: t, scale: { from: 0.4, to: 1 }, duration: 200, ease: 'Back.Out' });
  }

  private refreshJunctions(instant: boolean): void {
    for (const [id, v] of this.junctions) {
      const out = this.sim.state.junctions[id];
      const target = v.angles[out];
      if (instant) v.arrow.setRotation(target);
      else {
        const from = v.arrow.rotation;
        const to = from + Phaser.Math.Angle.Wrap(target - from);
        this.tweens.add({ targets: v.arrow, rotation: to, duration: 110, ease: 'Back.Out' });
        this.tweens.add({ targets: v.arrow, scale: v.arrow.scale * 1.15, duration: 70, yoyo: true });
      }
      // dim the exits the junction is not pointing to
      for (const bt of this.beltTiles) {
        const i = v.outs.indexOf(bt.belt);
        if (i >= 0) bt.tile.setTint(i === out ? 0xffffff : 0x8a8a8a);
      }
    }
  }

  private syncParcels(): void {
    const s = this.sim.state;
    const px = this.cell * 0.56;
    for (const p of s.parcels) {
      let v = this.parcels.get(p.id);
      if (!v) {
        v = createParcel(this, p.color, p.kind, p.revealed, px);
        this.parcels.set(p.id, v);
        v.setScale(0.3);
        this.tweens.add({ targets: v, scale: 1, duration: 200, ease: 'Back.Out' });
      }
      const pt = pointOnBelt(this.g.belts[p.belt], p.pos);
      const bob = p.kind === 'fragile' && this.g.belts[p.belt].rough ? Math.sin(this.time.now / 40) * 3 : 0;
      const sp = this.pos(pt.x, pt.y);
      v.setPosition(sp.x, sp.y - this.cell * 0.06 + bob);
      v.setDepth(100 + v.y / 10);
    }
  }

  private drawFx(): void {
    const g = this.fx;
    g.clear();
    const s = this.sim.state;
    for (const p of s.parcels) {
      if (p.kind !== 'express') continue;
      const v = this.parcels.get(p.id);
      if (!v) continue;
      const f = Math.max(0, p.expressLeft / p.expressMax);
      const col = f > 0.5 ? UI.good : f > 0.25 ? 0xffc53d : UI.bad;
      const r = this.cell * 0.42;
      g.lineStyle(6, UI.ink, 0.8).strokeCircle(v.x, v.y, r);
      g.lineStyle(4, col, 1).beginPath().arc(v.x, v.y, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2).strokePath();
    }
    // dock lights show waiting parcels; red when about to jam
    for (const [id, lights] of this.docks) {
      const q = s.queues[id]?.length ?? 0;
      lights.forEach((l, i) => l.setFillStyle(i < q ? (q >= 3 ? (Math.floor(this.time.now / 150) % 2 ? UI.bad : 0xffffff) : 0xffc53d) : 0x3a2f4f));
    }
  }

  private updateHud(): void {
    const s = this.sim.state;
    this.scoreText.setText(String(s.score));
    this.comboText.setText(s.combo >= 2 ? `COMBO ${s.combo}  x${multiplier(s.combo)}` : '');
    if (this.endless) {
      const t = Math.floor(s.t);
      this.timerText.setText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
      this.leftText.setText(`${s.delivered} delivered`);
    } else {
      const left = Math.max(0, Math.ceil(this.sim.shiftLength - s.t));
      this.timerText.setText(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
      const remaining = this.sim.totalParcels - s.delivered - s.mistakes;
      this.leftText.setText(`${Math.max(0, remaining)} parcels left`);
    }
    this.hearts.forEach((h, i) => {
      if (i < s.lives) h.setTexture('heart');
      else if (!this.tweens.isTweening(h)) h.setTexture('heart-empty');
    });
  }

  // ---------------- tutorial (level 1) ----------------

  private say(text: string, hideAfter = 0): void {
    this.tutorialText?.destroy();
    const t = this.add.text(W / 2, H - 46, text, textStyle(26, UI.creamCss, { wordWrap: { width: W - 60 } })).setOrigin(0.5).setDepth(1800);
    t.setBackgroundColor('#2b2340cc').setPadding(18, 10, 18, 10);
    this.tutorialText = t;
    this.tweens.add({ targets: t, scale: { from: 0.8, to: 1 }, duration: 200, ease: 'Back.Out' });
    if (hideAfter)
      this.time.delayedCall(hideAfter, () => {
        if (this.tutorialText === t) {
          t.destroy();
          this.tutorialText = null;
        }
      });
  }

  /** Freezes the line just before the first parcels reach a wrongly-set junction and points at it. */
  private tutorialCheck(): void {
    if (!this.level.tutorial) return;
    const s = this.sim.state;
    if (this.frozenFor !== null) {
      const p = s.parcels.find((q) => q.id === this.frozenFor);
      const node = p ? this.g.belts[p.belt].to : null;
      if (!p || !node || s.junctions[node] === wantedExit(this.sim, node, p)) {
        this.frozenFor = null;
        this.hand?.destroy();
        this.hand = null;
        this.say('Nice! Parcels follow the arrow on the junction.', 2500);
      }
      return;
    }
    for (const p of s.parcels) {
      if (p.id > 3 || this.guided.has(p.id)) continue;
      const b = this.g.belts[p.belt];
      if (!(b.to in s.junctions) || b.length - p.pos > 1.2) continue;
      this.guided.add(p.id);
      if (s.junctions[b.to] === wantedExit(this.sim, b.to, p)) continue;
      this.frozenFor = p.id;
      const n = this.g.nodes.get(b.to)!;
      this.say(`Tap the junction to point it at the ${p.color.toUpperCase()} truck!`);
      this.hand = this.add.image(this.pos(n.x, n.y).x + this.cell * 0.35, this.pos(n.x, n.y).y + this.cell * 0.55, 'hand').setDepth(1700).setScale(this.cell / 70);
      this.tweens.add({ targets: this.hand, y: this.hand.y - 14, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      return;
    }
  }

  // ---------------- results ----------------

  private finish(result: 'won' | 'lost'): void {
    const s = this.sim.state;
    const save = services.save;
    services.audio.stopMusic();
    const layer = this.add.container(0, 0).setDepth(2000);
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55).setInteractive());
    layer.add(panel(this, W / 2, H / 2, 620, 540));
    this.layer = layer;

    if (this.endless) {
      const best = s.score > save.endlessBest;
      if (best) {
        save.endlessBest = s.score;
        services.persist();
        services.platform.happytime();
      }
      services.audio.play('lose');
      layer.add(this.add.text(W / 2, H / 2 - 200, 'SHIFT OVER', textStyle(52, UI.goldCss)).setOrigin(0.5));
      layer.add(this.add.text(W / 2, H / 2 - 110, `${s.score}`, textStyle(72)).setOrigin(0.5));
      layer.add(this.add.text(W / 2, H / 2 - 40, best ? 'NEW PERSONAL BEST!' : `Best: ${save.endlessBest}`, textStyle(28, best ? UI.goldCss : UI.creamCss)).setOrigin(0.5));
      layer.add(this.add.text(W / 2, H / 2 + 10, `${s.delivered} delivered · best combo ${s.bestCombo} · ${Math.floor(s.t)}s`, textStyle(22, UI.inkCss, { strokeThickness: 0 })).setOrigin(0.5));
      layer.add(button(this, W / 2, H / 2 + 100, 'PLAY AGAIN', () => this.restart(true), { w: 300, color: UI.good }));
      layer.add(button(this, W / 2, H / 2 + 185, 'MAIN MENU', () => goto(this, 'Menu'), { w: 300, color: 0xa066f0 }));
      return;
    }

    const won = result === 'won';
    const stars = starsFor(won, s.mistakes);
    const hadThree = save.stars[this.level.id - 1] === 3;
    const rec = recordLevel(save, this.level.id, stars, won ? s.score : 0);
    services.persist();
    if (won && this.level.id === LEVEL_COUNT && stars === 3 && !hadThree) services.platform.happytime();

    services.audio.play(won ? 'win' : 'lose');
    layer.add(this.add.text(W / 2, H / 2 - 210, won ? 'SHIFT COMPLETE!' : 'SHIFT FAILED', textStyle(50, won ? UI.goldCss : '#ff8b8b')).setOrigin(0.5));
    for (let i = 0; i < 3; i++) {
      const st = this.add.image(W / 2 - 110 + i * 110, H / 2 - 115, 'star-empty').setScale(1.3);
      layer.add(st);
      if (i < stars)
        this.time.delayedCall(300 + i * 280, () => {
          st.setTexture('star');
          this.tweens.add({ targets: st, scale: { from: 2.2, to: 1.3 }, duration: 260, ease: 'Back.Out' });
          services.audio.play('star', i * 4);
          this.burst(st.x, st.y, 0xffd166, 12);
        });
    }
    layer.add(this.add.text(W / 2, H / 2 - 25, `Score ${s.score}${rec.newBest && won ? '  ·  NEW BEST!' : ''}`, textStyle(34)).setOrigin(0.5));
    const hint = won ? (s.mistakes === 0 ? 'Flawless sorting!' : `${s.mistakes} mistake${s.mistakes > 1 ? 's' : ''} · a flawless shift earns 3 stars`) : 'Watch the arrows and tap early. You can do it!';
    layer.add(this.add.text(W / 2, H / 2 + 25, hint, textStyle(22, UI.inkCss, { strokeThickness: 0 })).setOrigin(0.5));

    const hasNext = won && this.level.id < LEVEL_COUNT;
    if (hasNext) {
      layer.add(button(this, W / 2, H / 2 + 105, 'NEXT SHIFT ▶', () => this.restart(true, { level: this.level.id + 1 }), { w: 320, color: UI.good }));
      layer.add(button(this, W / 2 - 115, H / 2 + 190, 'RETRY', () => this.restart(true), { w: 200, h: 60, size: 26 }));
      layer.add(button(this, W / 2 + 115, H / 2 + 190, 'MENU', () => goto(this, 'Menu'), { w: 200, h: 60, size: 26, color: 0xa066f0 }));
    } else {
      layer.add(button(this, W / 2, H / 2 + 105, won ? 'PLAY AGAIN' : 'RETRY', () => this.restart(true), { w: 320, color: UI.good }));
      layer.add(button(this, W / 2, H / 2 + 190, 'MENU', () => goto(this, 'Menu'), { w: 320, h: 60, size: 26, color: 0xa066f0 }));
    }
    if (won) {
      const em = this.add.particles(W / 2, -10, 'confetti', {
        x: { min: -W / 2, max: W / 2 },
        speedY: { min: 120, max: 260 },
        speedX: { min: -60, max: 60 },
        rotate: { min: 0, max: 360 },
        lifespan: 3500,
        quantity: 2,
        frequency: 40,
        tint: [0xf0545c, 0x3f8cff, 0x3cc46a, 0xffc53d, 0xa066f0],
      });
      em.setDepth(1999);
      this.time.delayedCall(1800, () => em.stop());
    }
  }
}
