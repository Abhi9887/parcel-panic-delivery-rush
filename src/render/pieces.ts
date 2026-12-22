import Phaser from 'phaser';
import type { Color, ParcelKind } from '../core/types';
import { drawShape } from './textures';
import { COLOR_HEX, FONT, SHAPE, UI } from './theme';

export type ParcelView = Phaser.GameObjects.Container & {
  box: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Image;
  mark: Phaser.GameObjects.Text | null;
  kind: ParcelKind;
};

const MYSTERY_TINT = 0x9a93a8;

/** A parcel: shadow, tinted box, symbol, and a badge for special kinds. `px` is the box size in pixels. */
export function createParcel(scene: Phaser.Scene, color: Color, kind: ParcelKind, revealed: boolean, px: number): ParcelView {
  const c = scene.add.container(0, 0) as ParcelView;
  const s = (kind === 'heavy' ? px * 1.2 : px) / 64;
  const shadow = scene.add.image(0, s * 30, 'shadow').setScale(s);
  const box = scene.add.image(0, 0, 'box').setScale(s);
  c.add([shadow, box]);
  if (kind === 'heavy') {
    box.setTint(Phaser.Display.Color.ValueToColor(COLOR_HEX[color]).darken(15).color);
    c.add(scene.add.image(0, 0, 'bands').setScale(s));
  }
  if (kind === 'fragile') c.add(scene.add.image(0, 0, 'fragile').setScale(s));
  const icon = scene.add.image(0, -2 * s, 'ic-' + SHAPE[color]).setScale(s * 0.95);
  c.add(icon);
  c.mark = null;
  if (kind === 'mystery' && !revealed) {
    box.setTint(MYSTERY_TINT);
    icon.setTexture('ic-mystery');
    c.mark = scene.add.text(0, -3 * s, '?', { fontFamily: FONT, fontSize: `${Math.round(30 * s)}px`, fontStyle: 'bold', color: UI.inkCss }).setOrigin(0.5);
    c.add(c.mark);
  } else if (kind !== 'heavy') box.setTint(COLOR_HEX[color]);
  if (kind === 'express' || kind === 'fragile' || kind === 'heavy') {
    c.add(scene.add.image(26 * s, -24 * s, 'badge-' + kind).setScale(s * 1.1));
  }
  c.box = box;
  c.icon = icon;
  c.kind = kind;
  return c;
}

export function revealParcel(scene: Phaser.Scene, v: ParcelView, color: Color): void {
  v.box.setTint(COLOR_HEX[color]);
  v.icon.setTexture('ic-' + SHAPE[color]);
  v.mark?.destroy();
  v.mark = null;
  scene.tweens.add({ targets: v, scale: { from: 1.4, to: 1 }, duration: 250, ease: 'Back.Out' });
}

export const TRUCK_LOOKS = [
  { cab: 0xfff6e5, trim: 0x2b2340, pattern: 'none' },
  { cab: 0xff8a3d, trim: 0xfff6e5, pattern: 'stripe' },
  { cab: 0x9be7ff, trim: 0xffffff, pattern: 'dots' },
  { cab: 0xffd166, trim: 0xb8860b, pattern: 'gold' },
];

/**
 * A cute delivery truck facing right with its open cargo door on the left
 * (where the belt ends). Origin = the belt end point.
 */
export function createTruck(scene: Phaser.Scene, color: Color, cell: number, style = 0): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const look = TRUCK_LOOKS[style] ?? TRUCK_LOOKS[0];
  const g = scene.add.graphics();
  const u = cell / 100; // design units: 100 per cell
  const col = COLOR_HEX[color];
  const bx = -30 * u;
  const bw = 120 * u;
  const bh = 86 * u;
  const by = -bh / 2 - 6 * u;
  // shadow
  g.fillStyle(0x000000, 0.2).fillEllipse(bx + 95 * u, bh / 2 + 12 * u, 190 * u, 22 * u);
  // cab
  g.fillStyle(UI.ink).fillRoundedRect(bx + bw - 4 * u, by + 22 * u, 58 * u, bh - 18 * u, 14 * u);
  g.fillStyle(look.cab).fillRoundedRect(bx + bw, by + 22 * u, 50 * u, bh - 26 * u, 12 * u);
  g.fillStyle(0x9be7ff).fillRoundedRect(bx + bw + 18 * u, by + 30 * u, 26 * u, 24 * u, 6 * u);
  g.fillStyle(0xffffff, 0.6).fillRect(bx + bw + 22 * u, by + 33 * u, 6 * u, 16 * u);
  g.fillStyle(0xffe066).fillCircle(bx + bw + 46 * u, by + bh - 6 * u, 5 * u);
  // cargo box
  g.fillStyle(UI.ink).fillRoundedRect(bx - 4 * u, by - 4 * u, bw + 8 * u, bh + 8 * u, 14 * u);
  g.fillStyle(col).fillRoundedRect(bx, by, bw, bh, 12 * u);
  g.fillStyle(0xffffff, 0.25).fillRoundedRect(bx + 6 * u, by + 5 * u, bw - 12 * u, 14 * u, 6 * u);
  g.fillStyle(0x000000, 0.15).fillRect(bx, by + bh - 16 * u, bw, 16 * u);
  if (look.pattern === 'stripe') g.fillStyle(look.trim, 0.9).fillRect(bx, by + bh * 0.62, bw, 9 * u);
  if (look.pattern === 'dots') {
    g.fillStyle(0xffffff, 0.55);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) g.fillCircle(bx + 14 * u + i * 24 * u, by + 18 * u + j * 26 * u, 5 * u);
  }
  if (look.pattern === 'gold') g.lineStyle(5 * u, look.cab, 1).strokeRoundedRect(bx + 4 * u, by + 4 * u, bw - 8 * u, bh - 8 * u, 10 * u);
  // open back door (dark opening) where parcels go in
  g.fillStyle(0x3a2f4f).fillRoundedRect(bx - 2 * u, by + 10 * u, 24 * u, bh - 20 * u, 6 * u);
  g.fillStyle(0x000000, 0.25).fillRect(bx + 14 * u, by + 10 * u, 8 * u, bh - 20 * u);
  // wheels
  for (const wx of [bx + 22 * u, bx + 92 * u, bx + bw + 30 * u]) {
    g.fillStyle(UI.ink).fillCircle(wx, by + bh + 4 * u, 13 * u);
    g.fillStyle(0xbbbbbb).fillCircle(wx, by + bh + 4 * u, 5 * u);
  }
  // symbol plate: its own object so it can stay upright when the truck is rotated
  const plate = scene.add.graphics({ x: bx + 72 * u, y: by + bh / 2 });
  plate.fillStyle(0xffffff).lineStyle(4 * u, UI.ink).fillCircle(0, 0, 26 * u).strokeCircle(0, 0, 26 * u);
  plate.fillStyle(col).lineStyle(4 * u, UI.ink);
  drawShape(plate, SHAPE[color], 0, 0, 15 * u);
  c.add([g, plate]);
  c.setData('plate', plate);
  return c;
}

/** Loading dock: a machine with a roller door that pushes parcels onto the belt. */
export function createDock(scene: Phaser.Scene, cell: number): { c: Phaser.GameObjects.Container; lights: Phaser.GameObjects.Arc[] } {
  const c = scene.add.container(0, 0);
  const u = cell / 100;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.2).fillEllipse(-10 * u, 50 * u, 110 * u, 20 * u);
  g.fillStyle(UI.ink).fillRoundedRect(-64 * u, -54 * u, 92 * u, 104 * u, 14 * u);
  g.fillStyle(UI.wall).fillRoundedRect(-60 * u, -50 * u, 84 * u, 92 * u, 12 * u);
  g.fillStyle(0xd8cde6).fillRect(-50 * u, -30 * u, 64 * u, 58 * u);
  g.lineStyle(3 * u, 0xa89bbd);
  for (let i = 1; i < 6; i++) g.lineBetween(-50 * u, -30 * u + i * 10 * u, 14 * u, -30 * u + i * 10 * u);
  for (let i = 0; i < 6; i++) g.fillStyle(i % 2 ? UI.ink : 0xffc53d).fillRect(-60 * u + i * 14 * u, 34 * u, 14 * u, 8 * u);
  c.add(g);
  const lights = [0, 1, 2].map((i) => scene.add.circle(-36 * u + i * 22 * u, -40 * u, 6 * u, 0x3a2f4f).setStrokeStyle(2 * u, UI.ink));
  c.add(lights);
  return { c, lights };
}
