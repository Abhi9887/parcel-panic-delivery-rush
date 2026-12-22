import Phaser from 'phaser';
import { makeTextures } from '../render/textures';
import { services } from '../services';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    makeTextures(this);
    document.getElementById('boot')?.remove();
    services.platform.loadingStop();
    this.scene.start('Menu');
  }
}
