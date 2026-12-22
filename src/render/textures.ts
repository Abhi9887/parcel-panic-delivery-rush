import Phaser from 'phaser';
import { BELT_STYLES } from './theme';

/** All art is drawn procedurally at boot: no external assets, tiny download. */

function tex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({}, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

function starPoints(cx: number, cy: number, r1: number, r2: number, n = 5): Phaser.Math.Vector2[] {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    pts.push(new Phaser.Math.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  return pts;
}

/** Draws one of the five symbol shapes centred at (cx, cy). */
export function drawShape(g: Phaser.GameObjects.Graphics, shape: string, cx: number, cy: number, r: number): void {
  switch (shape) {
    case 'circle':
      g.fillCircle(cx, cy, r * 0.85);
      g.strokeCircle(cx, cy, r * 0.85);
      break;
    case 'square':
      g.fillRect(cx - r * 0.75, cy - r * 0.75, r * 1.5, r * 1.5);
      g.strokeRect(cx - r * 0.75, cy - r * 0.75, r * 1.5, r * 1.5);
      break;
    case 'triangle': {
      const pts = [new Phaser.Math.Vector2(cx, cy - r), new Phaser.Math.Vector2(cx + r, cy + r * 0.75), new Phaser.Math.Vector2(cx - r, cy + r * 0.75)];
      g.fillPoints(pts, true);
      g.strokePoints(pts, true);
      break;
    }
    case 'star': {
      const pts = starPoints(cx, cy + r * 0.08, r * 1.05, r * 0.45);
      g.fillPoints(pts, true);
      g.strokePoints(pts, true);
      break;
    }
    case 'diamond': {
      const pts = [new Phaser.Math.Vector2(cx, cy - r), new Phaser.Math.Vector2(cx + r * 0.8, cy), new Phaser.Math.Vector2(cx, cy + r), new Phaser.Math.Vector2(cx - r * 0.8, cy)];
      g.fillPoints(pts, true);
      g.strokePoints(pts, true);
      break;
    }
  }
}

export function makeTextures(scene: Phaser.Scene): void {
  // Parcel box, white-based so it can be tinted: top face, front face, tape.
  tex(scene, 'box', 64, 64, (g) => {
    g.fillStyle(0xffffff).fillRoundedRect(4, 6, 56, 52, 8);
    g.fillStyle(0xd2d2d2).fillRoundedRect(4, 40, 56, 18, { tl: 0, tr: 0, bl: 8, br: 8 });
    g.fillStyle(0xeeeeee).fillRect(28, 6, 8, 34);
    g.fillStyle(0xc4c4c4).fillRect(28, 40, 8, 18);
    g.lineStyle(3, 0x2b2340, 0.9).strokeRoundedRect(4, 6, 56, 52, 8);
  });
  tex(scene, 'shadow', 64, 24, (g) => {
    g.fillStyle(0x000000, 0.22).fillEllipse(32, 12, 60, 20);
  });
  for (const shape of ['circle', 'square', 'triangle', 'star', 'diamond']) {
    tex(scene, `ic-${shape}`, 40, 40, (g) => {
      g.fillStyle(0xffffff).lineStyle(4, 0x2b2340, 1);
      drawShape(g, shape, 20, 20, 14);
    });
  }
  tex(scene, 'ic-mystery', 40, 40, (g) => {
    g.fillStyle(0xffffff).lineStyle(4, 0x2b2340, 1);
    g.fillCircle(20, 20, 15).strokeCircle(20, 20, 15);
  });
  // heavy crate: metal bands overlay
  tex(scene, 'bands', 64, 64, (g) => {
    g.fillStyle(0x5a5a6e).fillRect(4, 14, 56, 6).fillRect(4, 44, 56, 6);
    g.fillStyle(0xb8b8c8).fillCircle(10, 17, 2).fillCircle(54, 17, 2).fillCircle(10, 47, 2).fillCircle(54, 47, 2);
  });
  // fragile: red/white tape stripes and a little glass
  tex(scene, 'fragile', 64, 64, (g) => {
    for (let i = 0; i < 7; i++) {
      g.fillStyle(i % 2 ? 0xffffff : 0xe23d4a).fillRect(4 + i * 8, 52, 8, 6);
    }
  });
  tex(scene, 'badge-fragile', 28, 28, (g) => {
    g.fillStyle(0xffffff).lineStyle(3, 0x2b2340).fillCircle(14, 14, 12).strokeCircle(14, 14, 12);
    g.fillStyle(0xe23d4a);
    g.fillTriangle(8, 7, 20, 7, 14, 15);
    g.fillRect(13, 14, 2, 6).fillRect(10, 20, 8, 2);
  });
  tex(scene, 'badge-express', 28, 28, (g) => {
    g.fillStyle(0xffd166).lineStyle(3, 0x2b2340).fillCircle(14, 14, 12).strokeCircle(14, 14, 12);
    g.fillStyle(0x2b2340);
    g.fillPoints([new Phaser.Math.Vector2(16, 4), new Phaser.Math.Vector2(8, 16), new Phaser.Math.Vector2(13, 16), new Phaser.Math.Vector2(11, 24), new Phaser.Math.Vector2(20, 11), new Phaser.Math.Vector2(15, 11)], true);
  });
  tex(scene, 'badge-heavy', 28, 28, (g) => {
    g.fillStyle(0x5a5a6e).lineStyle(3, 0x2b2340).fillCircle(14, 14, 12).strokeCircle(14, 14, 12);
    g.fillStyle(0xffffff).fillRect(8, 12, 12, 8);
    g.fillCircle(14, 10, 3);
  });

  // conveyor belt tiles (one per cosmetic style) + bumpy belt
  BELT_STYLES.forEach((st, i) => {
    tex(scene, `belt${i}`, 32, 32, (g) => {
      g.fillStyle(st.base).fillRect(0, 0, 32, 32);
      g.lineStyle(5, st.stripe, 1);
      g.beginPath().moveTo(8, 6).lineTo(18, 16).lineTo(8, 26).strokePath();
      g.fillStyle(0x000000, 0.18).fillRect(0, 0, 32, 3).fillRect(0, 29, 32, 3);
    });
  });
  tex(scene, 'beltRough', 32, 32, (g) => {
    g.fillStyle(0x6b5a4a).fillRect(0, 0, 32, 32);
    g.fillStyle(0xffc53d).fillRect(0, 0, 16, 32);
    g.fillStyle(0x2b2340).fillRect(16, 0, 16, 32);
    g.fillStyle(0x000000, 0.25).fillCircle(8, 16, 5).fillCircle(24, 16, 5);
    g.fillStyle(0xffffff, 0.35).fillCircle(7, 14, 2).fillCircle(23, 14, 2);
  });

  // junction turntable + direction arrow
  tex(scene, 'turntable', 96, 96, (g) => {
    g.fillStyle(0x000000, 0.25).fillCircle(48, 52, 42);
    g.fillStyle(0xfff6e5).fillCircle(48, 48, 42);
    g.lineStyle(5, 0x2b2340).strokeCircle(48, 48, 42);
    g.fillStyle(0xffd9a8).fillCircle(48, 48, 32);
    g.lineStyle(3, 0x2b2340, 0.4).strokeCircle(48, 48, 32);
  });
  tex(scene, 'arrow', 96, 96, (g) => {
    g.fillStyle(0xff8a3d).lineStyle(4, 0x2b2340);
    const pts = [
      new Phaser.Math.Vector2(22, 40),
      new Phaser.Math.Vector2(52, 40),
      new Phaser.Math.Vector2(52, 26),
      new Phaser.Math.Vector2(80, 48),
      new Phaser.Math.Vector2(52, 70),
      new Phaser.Math.Vector2(52, 56),
      new Phaser.Math.Vector2(22, 56),
    ];
    g.fillPoints(pts, true).strokePoints(pts, true);
  });
  tex(scene, 'ring', 96, 96, (g) => {
    g.lineStyle(6, 0xffffff, 1).strokeCircle(48, 48, 44);
  });

  // particles
  tex(scene, 'spark', 16, 16, (g) => {
    g.fillStyle(0xffffff).fillCircle(8, 8, 7);
  });
  tex(scene, 'confetti', 12, 8, (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 12, 8);
  });
  tex(scene, 'shard', 14, 14, (g) => {
    g.fillStyle(0xffffff).fillTriangle(0, 14, 7, 0, 14, 10);
  });

  // star for ratings
  tex(scene, 'star', 64, 64, (g) => {
    g.fillStyle(0xffd166).lineStyle(5, 0x2b2340);
    const pts = starPoints(32, 34, 28, 13);
    g.fillPoints(pts, true).strokePoints(pts, true);
  });
  tex(scene, 'star-empty', 64, 64, (g) => {
    g.fillStyle(0x6d5f82).lineStyle(5, 0x2b2340);
    const pts = starPoints(32, 34, 28, 13);
    g.fillPoints(pts, true).strokePoints(pts, true);
  });
  tex(scene, 'heart', 40, 36, (g) => {
    g.fillStyle(0xf0545c).lineStyle(4, 0x2b2340);
    g.fillCircle(12, 12, 9).fillCircle(28, 12, 9);
    g.fillTriangle(4, 16, 36, 16, 20, 33);
    g.beginPath().arc(12, 12, 9, Math.PI * 0.75, Math.PI * 1.95).strokePath();
    g.beginPath().arc(28, 12, 9, Math.PI * 1.05, Math.PI * 0.25).strokePath();
    g.lineBetween(5, 18, 20, 33).lineBetween(35, 18, 20, 33);
  });
  tex(scene, 'heart-empty', 40, 36, (g) => {
    g.fillStyle(0x6d5f82);
    g.fillCircle(12, 12, 9).fillCircle(28, 12, 9);
    g.fillTriangle(4, 16, 36, 16, 20, 33);
  });
  tex(scene, 'hand', 64, 64, (g) => {
    g.fillStyle(0xffffff).lineStyle(4, 0x2b2340);
    g.fillRoundedRect(22, 4, 14, 34, 7).strokeRoundedRect(22, 4, 14, 34, 7);
    g.fillRoundedRect(14, 26, 40, 32, 12).strokeRoundedRect(14, 26, 40, 32, 12);
  });
}
