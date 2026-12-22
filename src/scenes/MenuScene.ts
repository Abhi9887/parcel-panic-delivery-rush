import Phaser from 'phaser';
import { COLORS } from '../core/types';
import { createParcel, createTruck } from '../render/pieces';
import { BELT_STYLES as BELT_LOOKS, H, PORTRAIT, textStyle, UI, W } from '../render/theme';
import { button, drawFloor, fadeIn, goto, panel } from '../render/ui';
import { services } from '../services';
import { BELT_STYLES, LEVEL_COUNT, totalStars, TRUCK_STYLES } from '../systems/save';

export class MenuScene extends Phaser.Scene {
  private belt!: Phaser.GameObjects.TileSprite;
  private parade: Phaser.GameObjects.Container[] = [];
  private truckX = 1110;

  constructor() {
    super('Menu');
  }

  create(): void {
    fadeIn(this);
    services.platform.gameplayStop();
    const save = services.save;
    drawFloor(this, W, H);

    // decorative conveyor with parcels riding into a truck
    const by = PORTRAIT ? H - 300 : 610;
    // portrait: push the title block down so the tall screen is balanced
    const oy = PORTRAIT ? 170 : 0;
    this.truckX = W - 170;
    const look = BELT_LOOKS[save.cosmetics.belt] ?? BELT_LOOKS[0];
    this.add.rectangle(W / 2, by + 8, W + 20, 60, UI.ink, 0.35);
    this.add.rectangle(W / 2, by, W + 20, 60, look.rail).setStrokeStyle(4, UI.ink);
    this.belt = this.add.tileSprite(W / 2, by, W + 20, 46, `belt${save.cosmetics.belt}`).setTileScale(46 / 32);
    const truck = createTruck(this, 'blue', 120, save.cosmetics.truck).setPosition(this.truckX, by - 18);
    this.tweens.add({ targets: truck, y: by - 21, duration: 300, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    this.parade = [];
    for (let i = 0; i < 6; i++) {
      const p = createParcel(this, COLORS[i % COLORS.length], i === 2 ? 'express' : i === 4 ? 'heavy' : 'normal', true, 56);
      p.setPosition(i * 190, by - 12);
      this.parade.push(p);
    }
    truck.setDepth(5);

    // title
    const title = this.add.text(W / 2, 118 + oy, 'PARCEL PANIC', textStyle(PORTRAIT ? 78 : 96, UI.goldCss, { strokeThickness: 14 })).setOrigin(0.5);
    title.setShadow(0, 8, '#2b2340', 0, true, true);
    this.tweens.add({ targets: title, angle: { from: -2, to: 2 }, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    const ribbon = this.add.graphics();
    ribbon.fillStyle(UI.ink).fillRoundedRect(W / 2 - 190, 178 + oy, 380, 58, 16);
    ribbon.fillStyle(UI.accent).fillRoundedRect(W / 2 - 186, 174 + oy, 372, 54, 14);
    this.add.text(W / 2, 201 + oy, 'DELIVERY RUSH', textStyle(38)).setOrigin(0.5);

    const next = Math.min(save.unlocked, LEVEL_COUNT);
    const firstUnfinished = save.stars.findIndex((s, i) => s === 0 && i < save.unlocked);
    const playLevel = firstUnfinished >= 0 ? firstUnfinished + 1 : next;
    const play = button(this, W / 2, 310 + oy * 1.4, `PLAY  ·  LEVEL ${playLevel}`, () => goto(this, 'Game', { level: playLevel }), { w: 400, h: 86, size: 40, color: UI.good });
    this.tweens.add({ targets: play, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    button(this, W / 2 - 135, 412 + oy * 1.6, 'LEVELS', () => goto(this, 'LevelSelect'), { w: 250 });
    button(this, W / 2 + 135, 412 + oy * 1.6, 'ENDLESS', () => goto(this, 'Game', { endless: true }), { w: 250, color: 0xa066f0 });

    this.add.text(W / 2, 478 + oy * 1.7, `★ ${totalStars(save)} / ${LEVEL_COUNT * 3}${PORTRAIT ? '\n' : '     '}Endless best: ${save.endlessBest}`, textStyle(24)).setOrigin(0.5);

    // settings + garage (top corners)
    const sfx = button(this, 90, 46, '', () => {
      save.settings.sound = !save.settings.sound;
      services.persist();
      services.applyAudioSettings();
      sfx.setLabel(save.settings.sound ? 'SFX: ON' : 'SFX: OFF');
    }, { w: 150, h: 54, size: 22, color: 0x3f8cff });
    sfx.setLabel(save.settings.sound ? 'SFX: ON' : 'SFX: OFF');
    const mus = button(this, 250, 46, '', () => {
      save.settings.music = !save.settings.music;
      services.persist();
      services.applyAudioSettings();
      mus.setLabel(save.settings.music ? 'MUSIC: ON' : 'MUSIC: OFF');
    }, { w: 160, h: 54, size: 22, color: 0x3f8cff });
    mus.setLabel(save.settings.music ? 'MUSIC: ON' : 'MUSIC: OFF');
    button(this, W - 110, 46, 'GARAGE', () => this.openGarage(), { w: 180, h: 54, size: 24, color: 0xffc53d });

    this.add.text(W / 2, H - (PORTRAIT ? 60 : 22), 'Tap junctions to steer parcels into the matching truck!', textStyle(20, undefined, { wordWrap: { width: W - 60 } })).setOrigin(0.5).setDepth(6);
    services.audio.startMusic();
  }

  update(_t: number, dms: number): void {
    const dt = dms / 1000;
    this.belt.tilePositionX -= (90 * dt) / (46 / 32);
    for (const p of this.parade) {
      p.x += 90 * dt;
      if (p.x > this.truckX - 20) p.x -= 6 * 190;
      p.setVisible(p.x < this.truckX - 35);
    }
  }

  /** Cosmetics earned with stars. */
  private openGarage(): void {
    const save = services.save;
    const stars = totalStars(save);
    const layer = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55).setInteractive();
    // portrait: trucks in a 2x2 grid, everything shifted into a taller panel
    const P = PORTRAIT;
    const ph = P ? 900 : 560;
    const pt = H / 2 - ph / 2; // panel top: every row is placed relative to it
    layer.add([dim, panel(this, W / 2, H / 2, P ? 680 : 900, ph)]);
    layer.add(this.add.text(W / 2, pt + 32, 'GARAGE', textStyle(48, UI.goldCss)).setOrigin(0.5));
    layer.add(this.add.text(W / 2, pt + 80, `Earn stars to unlock new looks!  (you have ★ ${stars})`, textStyle(22, undefined, { wordWrap: { width: W - 100 } })).setOrigin(0.5));
    const render = () => {
      layer.list.filter((o) => o.getData('opt')).forEach((o) => o.destroy());
      TRUCK_STYLES.forEach((st, i) => {
        const x = P ? W / 2 - 150 + (i % 2) * 300 : W / 2 - 300 + i * 200;
        const ty = pt + 170 + (P ? Math.floor(i / 2) * 170 : 0);
        const locked = stars < st.stars;
        const t = createTruck(this, 'red', 90, i).setPosition(x - 40, ty).setData('opt', 1);
        if (locked) t.setAlpha(0.35);
        const b = button(this, x, ty + 80, locked ? `★ ${st.stars}` : save.cosmetics.truck === i ? '✓ ' + st.name : st.name, () => {
          save.cosmetics.truck = i;
          services.persist();
          render();
        }, { w: 180, h: 50, size: 20, disabled: locked, color: save.cosmetics.truck === i ? UI.good : 0x3f8cff });
        b.setData('opt', 1);
        layer.add([t, b]);
      });
      BELT_STYLES.forEach((st, i) => {
        const x = W / 2 - 220 + i * 220;
        const locked = stars < st.stars;
        const sw = this.add.tileSprite(x, pt + 340 + (P ? 170 : 0), 170, 40, `belt${i}`).setTileScale(40 / 32).setData('opt', 1).setAlpha(locked ? 0.35 : 1);
        const b = button(this, x, pt + 402 + (P ? 170 : 0), locked ? `★ ${st.stars}` : save.cosmetics.belt === i ? '✓ ' + st.name : st.name, () => {
          save.cosmetics.belt = i;
          services.persist();
          render();
        }, { w: 190, h: 50, size: 20, disabled: locked, color: save.cosmetics.belt === i ? UI.good : 0x3f8cff });
        b.setData('opt', 1);
        layer.add([sw, b]);
      });
    };
    render();
    layer.add(button(this, W / 2, pt + (P ? 760 : 500), 'DONE', () => this.scene.restart(), { w: 200, color: UI.good }));
  }
}
