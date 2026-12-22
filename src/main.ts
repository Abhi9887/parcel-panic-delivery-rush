import Phaser from 'phaser';
import { services } from './services';
import { H, PORTRAIT, setOrientation, W, wantsPortrait } from './render/theme';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { GameScene } from './scenes/GameScene';

// Keep the page itself from scrolling, zooming or opening menus while playing.
const block = (e: Event) => e.preventDefault();
window.addEventListener('keydown', (e) => {
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) e.preventDefault();
});
window.addEventListener('contextmenu', block);
window.addEventListener('wheel', block, { passive: false });
document.addEventListener('touchmove', block, { passive: false });
document.addEventListener('gesturestart', block);
// iOS: audio may only resume inside a user gesture
for (const ev of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(ev, () => services.audio.unlock(), { capture: true });

/** On rotation: switch design size and rebuild the visible scenes for the new layout. */
function watchOrientation(game: Phaser.Game): void {
  let timer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const p = wantsPortrait();
      if (p === PORTRAIT) return;
      setOrientation(p);
      game.scale.setGameSize(W, H);
      for (const s of game.scene.getScenes(true)) {
        // a running level keeps going after a rotation: it restarts paused at the same level
        s.scene.restart((s as any).restartData?.() ?? undefined);
      }
    }, 150);
  });
}

async function start(): Promise<void> {
  setOrientation(wantsPortrait());
  await services.init();
  services.platform.loadingStart();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: '#2b2340',
    banner: false,
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
    fps: { target: 60, smoothStep: true },
    scene: [BootScene, MenuScene, LevelSelectScene, GameScene],
  });
  (window as any).__game = game; // exposed for automated browser tests
  watchOrientation(game);
}

void start();
