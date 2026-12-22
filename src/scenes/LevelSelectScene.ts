import Phaser from 'phaser';
import { LEVELS } from '../core/levels';
import { H, PORTRAIT, textStyle, UI, W } from '../render/theme';
import { button, drawFloor, fadeIn, goto } from '../render/ui';
import { services } from '../services';

export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('LevelSelect');
  }

  create(): void {
    fadeIn(this);
    drawFloor(this, W, H);
    const save = services.save;
    this.add.text(PORTRAIT ? W / 2 + 80 : W / 2, 64, 'CHOOSE A SHIFT', textStyle(PORTRAIT ? 44 : 54, UI.goldCss, { strokeThickness: 10 })).setOrigin(0.5);
    button(this, 100, 64, '◀ BACK', () => goto(this, 'Menu'), { w: 160, h: 56, size: 24, color: 0x3f8cff });

    LEVELS.forEach((lv, i) => {
      // landscape 5x4 grid, portrait 4x5 grid
      const perRow = PORTRAIT ? 4 : 5;
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const dx = PORTRAIT ? 170 : 220;
      const x = W / 2 - ((perRow - 1) * dx) / 2 + col * dx;
      const y = (PORTRAIT ? 250 : 175) + row * (PORTRAIT ? (H - 380) / 4 : 135);
      const locked = lv.id > save.unlocked;
      const stars = save.stars[i];
      const color = locked ? 0x8d7fa3 : stars === 3 ? UI.good : UI.accent;
      const b = button(this, x, y, locked ? '🔒' : String(lv.id), () => goto(this, 'Game', { level: lv.id }), { w: PORTRAIT ? 150 : 180, h: 84, size: 40, color, disabled: locked });
      if (locked) b.label.setText('LOCKED').setFontSize(22);
      for (let s = 0; s < 3; s++) this.add.image(x - 40 + s * 40, y + 50, s < stars ? 'star' : 'star-empty').setScale(0.48);
      if (!locked) this.add.text(x, y - 56, lv.name, textStyle(18, undefined, { wordWrap: { width: PORTRAIT ? 160 : 210 } })).setOrigin(0.5);
    });
  }
}
