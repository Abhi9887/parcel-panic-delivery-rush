import Phaser from 'phaser';
import { services } from '../services';
import { textStyle, UI } from './theme';

export interface ButtonOpts {
  w?: number;
  h?: number;
  color?: number;
  size?: number;
  disabled?: boolean;
}

export type Button = Phaser.GameObjects.Container & { setLabel(t: string): void; label: Phaser.GameObjects.Text };

/** Chunky cartoon button: drop shadow, press animation, click sound. */
export function button(scene: Phaser.Scene, x: number, y: number, text: string, onClick: () => void, o: ButtonOpts = {}): Button {
  const w = o.w ?? 240;
  const h = o.h ?? 68;
  const color = o.disabled ? 0x8d7fa3 : (o.color ?? UI.accent);
  const c = scene.add.container(x, y) as Button;
  const g = scene.add.graphics();
  g.fillStyle(UI.ink, 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 18);
  g.fillStyle(color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
  g.fillStyle(0xffffff, 0.22).fillRoundedRect(-w / 2 + 8, -h / 2 + 6, w - 16, h * 0.32, 12);
  g.lineStyle(4, UI.ink, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
  const label = scene.add.text(0, -2, text, textStyle(o.size ?? 30)).setOrigin(0.5);
  c.add([g, label]);
  c.label = label;
  c.setLabel = (t: string) => label.setText(t);
  c.setSize(w, h + 6);
  if (!o.disabled) {
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', () => scene.tweens.add({ targets: c, scale: 1.05, duration: 90 }));
    c.on('pointerout', () => scene.tweens.add({ targets: c, scale: 1, duration: 90 }));
    c.on('pointerdown', () => {
      services.audio.unlock();
      c.setScale(0.94);
    });
    c.on('pointerup', () => {
      c.setScale(1);
      services.audio.play('click');
      onClick();
    });
  }
  return c;
}

/** Rounded panel with an outline. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color: number = UI.cream): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(UI.ink, 1).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 26);
  g.fillStyle(color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 26);
  g.lineStyle(5, UI.ink, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 26);
  return g;
}

/** Fade the camera out, then start another scene (which fades in). */
export function goto(scene: Phaser.Scene, key: string, data?: object): void {
  if ((scene as any).__leaving) return;
  (scene as any).__leaving = true;
  scene.input.enabled = false;
  scene.cameras.main.fadeOut(180, 43, 35, 64);
  scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start(key, data));
}

export function fadeIn(scene: Phaser.Scene): void {
  (scene as any).__leaving = false;
  scene.input.enabled = true; // the input plugin survives scene restarts
  scene.cameras.main.fadeIn(220, 43, 35, 64);
}

/** Warm warehouse floor with tiles, used behind every scene. */
export function drawFloor(scene: Phaser.Scene, w: number, h: number): void {
  const g = scene.add.graphics();
  g.fillStyle(UI.floor).fillRect(0, 0, w, h);
  g.lineStyle(2, UI.floorLine, 1);
  for (let x = 0; x <= w; x += 80) g.lineBetween(x, 0, x, h);
  for (let y = 0; y <= h; y += 80) g.lineBetween(0, y, w, y);
  // painted safety lines at the edges
  g.fillStyle(0xffc53d, 0.55);
  for (let x = -40; x < w; x += 60) {
    g.fillTriangle(x, h, x + 30, h, x + 60, h - 14);
  }
  g.setDepth(-10);
}
