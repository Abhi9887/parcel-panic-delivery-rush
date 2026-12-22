// Pure data types shared by the simulation, level data and renderer.

export type Color = 'red' | 'blue' | 'green' | 'yellow' | 'purple';
export const COLORS: Color[] = ['red', 'blue', 'green', 'yellow', 'purple'];

export type ParcelKind = 'normal' | 'express' | 'fragile' | 'heavy' | 'mystery';

export interface Pt {
  x: number;
  y: number;
}

/**
 * source   – parcels enter here (exactly one outgoing belt)
 * junction – one or more inputs; with 2+ outputs the player can rotate it
 * scanner  – reveals mystery parcels (exactly one outgoing belt)
 * truck    – delivery target (no outgoing belts), has a color
 */
export type NodeType = 'source' | 'junction' | 'scanner' | 'truck';

export interface NodeDef {
  id: string;
  type: NodeType;
  x: number; // grid cell
  y: number;
  color?: Color; // trucks only
}

export interface BeltDef {
  from: string;
  to: string;
  /** intermediate grid corners; every segment must be horizontal or vertical */
  via?: Pt[];
  /** bumpy belt: fragile parcels break on it */
  rough?: boolean;
}

export interface SpawnDef {
  t: number; // seconds from shift start
  source: string;
  color: Color;
  kind: ParcelKind;
}

export interface LayoutDef {
  cols: number;
  rows: number;
  nodes: NodeDef[];
  belts: BeltDef[];
}

export interface LevelDef extends LayoutDef {
  id: number; // 1-based
  name: string;
  /** belt speed in cells / second */
  speed: number;
  lives: number;
  spawns: SpawnDef[];
  /** shown once before play: introduces a new mechanic */
  intro?: { title: string; text: string; kind?: ParcelKind };
  tutorial?: boolean;
}
