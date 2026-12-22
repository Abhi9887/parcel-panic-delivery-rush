import type { Color } from '../core/types';

/** Design resolution. Live ES-module bindings: every scene reads the current values. */
export let W = 1280;
export let H = 720;
export let PORTRAIT = false;

/**
 * Landscape (720 tall) or portrait (720 wide). The long side stretches to the
 * screen's aspect (16:9 up to 20:9) so tall phones get no black bars.
 */
export function setOrientation(portrait: boolean): void {
  PORTRAIT = portrait;
  const long = Math.max(window.innerWidth, window.innerHeight);
  const short = Math.max(1, Math.min(window.innerWidth, window.innerHeight));
  const len = Math.round(Math.min(1600, Math.max(1280, (720 * long) / short)));
  W = portrait ? 720 : len;
  H = portrait ? len : 720;
}

export const wantsPortrait = (): boolean => window.innerHeight > window.innerWidth * 1.1;

export const FONT = '"Trebuchet MS", "Arial Rounded MT Bold", Verdana, sans-serif';

/** Parcel/truck colors. Each also has a unique shape so color is never the only cue. */
export const COLOR_HEX: Record<Color, number> = {
  red: 0xf0545c,
  blue: 0x3f8cff,
  green: 0x3cc46a,
  yellow: 0xffc53d,
  purple: 0xa066f0,
};

export const SHAPE: Record<Color, string> = {
  red: 'circle',
  blue: 'square',
  green: 'triangle',
  yellow: 'star',
  purple: 'diamond',
};

export const UI = {
  ink: 0x2b2340,
  inkCss: '#2b2340',
  cream: 0xfff6e5,
  creamCss: '#fff6e5',
  accent: 0xff8a3d,
  accentCss: '#ff8a3d',
  good: 0x3cc46a,
  bad: 0xf0545c,
  gold: 0xffd166,
  goldCss: '#ffd166',
  floor: 0xe8d9bd,
  floorLine: 0xdcc9a7,
  wall: 0x7a5c8f,
};

export const BELT_STYLES = [
  { base: 0x434756, stripe: 0x5b6072, rail: 0xffc53d },
  { base: 0x2f8f83, stripe: 0x45b3a5, rail: 0xfff6e5 },
  { base: 0xd65a8c, stripe: 0xf08bb3, rail: 0xfff6e5 },
];

export function textStyle(size: number, color = UI.creamCss, extra: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: FONT,
    fontSize: `${size}px`,
    fontStyle: 'bold',
    color,
    stroke: UI.inkCss,
    strokeThickness: Math.max(3, Math.round(size / 6)),
    align: 'center',
    ...extra,
  };
}
