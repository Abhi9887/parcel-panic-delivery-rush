import { bestExit, scannedBeforeChoice, pointOnBelt, type Graph, type Belt } from './graph';
import { rngNext, rngPick } from './rng';
import { deliveryPoints } from './scoring';
import type { Color, LevelDef, ParcelKind, SpawnDef } from './types';

/** Minimum gap between parcels on one belt, in cells. */
export const SPACING = 1.0;
export const HEAVY_FACTOR = 0.55;
/** A source that has more than this many parcels waiting overflows (costs a life). */
export const MAX_QUEUE = 3;
/** Fixed simulation step: logic is identical at 60, 144 or 165 Hz. */
export const STEP = 1 / 60;

export interface Parcel {
  id: number;
  color: Color;
  kind: ParcelKind;
  revealed: boolean;
  belt: number;
  pos: number;
  expressLeft: number;
  expressMax: number;
  waiting: boolean;
}

export interface EndlessState {
  rng: { seed: number };
  nextT: number;
  count: number;
}

/** All mutable game state. Plain JSON data, so it can be snapshotted for rewind. */
export interface SimState {
  t: number;
  speed: number;
  parcels: Parcel[];
  junctions: Record<string, number>;
  queues: Record<string, { color: Color; kind: ParcelKind }[]>;
  spawnIdx: number;
  score: number;
  combo: number;
  bestCombo: number;
  lives: number;
  delivered: number;
  mistakes: number;
  nextId: number;
  result: 'playing' | 'won' | 'lost';
  endless: EndlessState | null;
}

export type MistakeReason = 'wrong' | 'broken' | 'expired' | 'overflow';

export type SimEvent =
  | { type: 'spawn'; id: number; source: string }
  | { type: 'pass'; id: number; node: string; out: number; t: number }
  | { type: 'scan'; id: number; node: string }
  | { type: 'deliver'; id: number; truck: string; points: number; combo: number; color: Color; kind: ParcelKind }
  | { type: 'mistake'; id: number | null; reason: MistakeReason; x: number; y: number; truck?: string; color?: Color; kind?: ParcelKind }
  | { type: 'switch'; node: string; out: number }
  | { type: 'end'; result: 'won' | 'lost' };

export interface SimOptions {
  endlessSeed?: number;
}

export class Sim {
  state: SimState;
  events: SimEvent[] = [];
  readonly spawns: SpawnDef[];
  readonly sources: string[];

  constructor(public readonly g: Graph, public readonly level: LevelDef, opts: SimOptions = {}) {
    this.spawns = [...level.spawns].sort((a, b) => a.t - b.t);
    this.sources = [...g.nodes.values()].filter((n) => n.type === 'source').map((n) => n.id);
    const junctions: Record<string, number> = {};
    const queues: SimState['queues'] = {};
    for (const n of g.nodes.values()) {
      if (n.type === 'junction' && n.outs.length > 1) junctions[n.id] = 0;
      if (n.type === 'source') queues[n.id] = [];
    }
    this.state = {
      t: 0,
      speed: level.speed,
      parcels: [],
      junctions,
      queues,
      spawnIdx: 0,
      score: 0,
      combo: 0,
      bestCombo: 0,
      lives: level.lives,
      delivered: 0,
      mistakes: 0,
      nextId: 1,
      result: 'playing',
      endless: opts.endlessSeed !== undefined ? { rng: { seed: opts.endlessSeed }, nextT: 1.5, count: 0 } : null,
    };
  }

  get isEndless(): boolean {
    return this.state.endless !== null;
  }

  /** Length of the shift (time when the last parcel arrives). */
  get shiftLength(): number {
    return this.spawns.length ? this.spawns[this.spawns.length - 1].t : 0;
  }

  get totalParcels(): number {
    return this.spawns.length;
  }

  snapshot(): SimState {
    return structuredClone(this.state);
  }

  restore(s: SimState): void {
    this.state = structuredClone(s);
  }

  /** Rotate a junction to its next output. Returns false if it is not interactive. */
  toggle(nodeId: string): boolean {
    const s = this.state;
    if (s.result !== 'playing' || !(nodeId in s.junctions)) return false;
    const outs = this.g.nodes.get(nodeId)!.outs.length;
    s.junctions[nodeId] = (s.junctions[nodeId] + 1) % outs;
    this.events.push({ type: 'switch', node: nodeId, out: s.junctions[nodeId] });
    return true;
  }

  setJunction(nodeId: string, out: number): void {
    if (nodeId in this.state.junctions && this.state.junctions[nodeId] !== out) {
      this.state.junctions[nodeId] = out;
      this.events.push({ type: 'switch', node: nodeId, out });
    }
  }

  /** Drain and return the events produced since the last call. */
  takeEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  step(dt: number = STEP): void {
    const s = this.state;
    if (s.result !== 'playing') return;
    s.t += dt;
    if (s.endless) this.endlessSpawns(s.endless);
    else
      while (s.spawnIdx < this.spawns.length && this.spawns[s.spawnIdx].t <= s.t) {
        const sp = this.spawns[s.spawnIdx++];
        this.enqueue(sp.source, sp.color, sp.kind);
      }
    this.feedSources();
    this.move(dt);
    if (s.result !== 'playing') return;
    if (!s.endless && s.spawnIdx >= this.spawns.length && s.parcels.length === 0 && Object.values(s.queues).every((q) => q.length === 0)) {
      s.result = 'won';
      this.events.push({ type: 'end', result: 'won' });
    }
  }

  private enqueue(source: string, color: Color, kind: ParcelKind): void {
    const q = this.state.queues[source];
    q.push({ color, kind });
    if (q.length > MAX_QUEUE) {
      const dropped = q.shift()!;
      const n = this.g.nodes.get(source)!;
      this.mistake(null, 'overflow', n.x, n.y, { color: dropped.color, kind: dropped.kind });
    }
  }

  private tailPos(beltId: number): number {
    let m = Infinity;
    for (const p of this.state.parcels) if (p.belt === beltId && p.pos < m) m = p.pos;
    return m;
  }

  private feedSources(): void {
    const s = this.state;
    for (const src of this.sources) {
      const q = s.queues[src];
      if (!q.length) continue;
      const beltId = this.g.nodes.get(src)!.outs[0];
      if (this.tailPos(beltId) < SPACING) continue;
      const { color, kind } = q.shift()!;
      const dist = this.g.dist.get(src)![color].any;
      const expressMax = kind === 'express' ? (dist / s.speed) * 1.7 + 2.5 : 0;
      const p: Parcel = { id: s.nextId++, color, kind, revealed: kind !== 'mystery', belt: beltId, pos: 0, expressLeft: expressMax, expressMax, waiting: false };
      s.parcels.push(p);
      this.events.push({ type: 'spawn', id: p.id, source: src });
    }
  }

  private move(dt: number): void {
    const s = this.state;
    const byBelt: Parcel[][] = this.g.belts.map(() => []);
    for (const p of s.parcels) byBelt[p.belt].push(p);
    for (const list of byBelt) list.sort((a, b) => b.pos - a.pos);
    const gone = new Set<number>();

    for (const bid of this.g.order) {
      const belt = this.g.belts[bid];
      const list = byBelt[bid].slice(); // snapshot: parcels transferred in this tick are not moved twice
      let limit = Infinity;
      for (const p of list) {
        if (s.result !== 'playing') return;
        const sp = s.speed * (p.kind === 'heavy' ? HEAVY_FACTOR : 1);
        p.pos = Math.min(p.pos + sp * dt, limit);
        if (p.kind === 'express') {
          p.expressLeft -= dt;
          if (p.expressLeft <= 0) {
            this.resolveMistake(p, belt, 'expired', gone);
            continue;
          }
        }
        if (p.kind === 'fragile' && belt.rough && p.pos >= belt.length * 0.5) {
          this.resolveMistake(p, belt, 'broken', gone);
          continue;
        }
        if (p.pos >= belt.length) {
          if (this.arrive(p, belt, p.pos - belt.length, byBelt, gone)) continue;
        }
        limit = p.pos - SPACING;
      }
    }
    if (gone.size) s.parcels = s.parcels.filter((p) => !gone.has(p.id));
  }

  /** Handles a parcel reaching the end of its belt. Returns true if it left the belt. */
  private arrive(p: Parcel, belt: Belt, overflow: number, byBelt: Parcel[][], gone: Set<number>): boolean {
    const s = this.state;
    const node = this.g.nodes.get(belt.to)!;
    if (node.type === 'truck') {
      gone.add(p.id);
      if (p.color === node.color) {
        s.combo++;
        s.bestCombo = Math.max(s.bestCombo, s.combo);
        s.delivered++;
        const pts = deliveryPoints(p.kind, s.combo, p.expressMax ? p.expressLeft / p.expressMax : 0);
        s.score += pts;
        this.events.push({ type: 'deliver', id: p.id, truck: node.id, points: pts, combo: s.combo, color: p.color, kind: p.kind });
      } else {
        this.mistake(p.id, 'wrong', node.x, node.y, { truck: node.id, color: p.color, kind: p.kind });
      }
      return true;
    }
    const out = node.outs.length > 1 ? s.junctions[node.id] : 0;
    const ob = this.g.belts[node.outs[out]];
    let tail = Infinity;
    for (const q of byBelt[ob.id]) if (!gone.has(q.id) && q.pos < tail) tail = q.pos;
    if (tail < SPACING) {
      p.pos = belt.length;
      p.waiting = true;
      return false;
    }
    if (node.type === 'scanner' && !p.revealed) {
      p.revealed = true;
      this.events.push({ type: 'scan', id: p.id, node: node.id });
    }
    p.belt = ob.id;
    p.pos = Math.min(overflow, tail - SPACING, ob.length);
    p.waiting = false;
    byBelt[ob.id].push(p);
    byBelt[ob.id].sort((a, b) => b.pos - a.pos);
    if (node.outs.length > 1) this.events.push({ type: 'pass', id: p.id, node: node.id, out, t: s.t });
    return true;
  }

  private resolveMistake(p: Parcel, belt: Belt, reason: MistakeReason, gone: Set<number>): void {
    gone.add(p.id);
    const pt = pointOnBelt(belt, p.pos);
    this.mistake(p.id, reason, pt.x, pt.y, { color: p.color, kind: p.kind });
  }

  private mistake(id: number | null, reason: MistakeReason, x: number, y: number, extra: { truck?: string; color?: Color; kind?: ParcelKind }): void {
    const s = this.state;
    s.combo = 0;
    s.mistakes++;
    s.lives = Math.max(0, s.lives - 1);
    this.events.push({ type: 'mistake', id, reason, x, y, ...extra });
    if (s.lives <= 0) {
      s.result = 'lost';
      this.events.push({ type: 'end', result: 'lost' });
    }
  }

  // ---------- endless mode ----------

  /** Difficulty curve for endless mode as a pure function of elapsed time. */
  static endlessCurve(t: number, baseSpeed: number): { speed: number; gap: number; kinds: ParcelKind[] } {
    const kinds: ParcelKind[] = ['normal'];
    if (t > 25) kinds.push('express');
    if (t > 50) kinds.push('heavy');
    if (t > 80) kinds.push('fragile');
    if (t > 110) kinds.push('mystery');
    return { speed: Math.min(3.6, baseSpeed + t * 0.008), gap: Math.max(0.75, 2.6 - t * 0.012), kinds };
  }

  private endlessSpawns(e: EndlessState): void {
    const s = this.state;
    const curve = Sim.endlessCurve(s.t, this.level.speed);
    s.speed = curve.speed;
    while (s.t >= e.nextT) {
      const src = rngPick(e.rng, this.sources);
      const reach = this.g.trucks.filter((c) => this.g.dist.get(src)![c].any < Infinity);
      const color = rngPick(e.rng, reach);
      let kind: ParcelKind = rngNext(e.rng) < 0.6 ? 'normal' : rngPick(e.rng, curve.kinds);
      // only generate what is solvable from this source
      if (kind === 'fragile' && this.g.dist.get(src)![color].safe === Infinity) kind = 'normal';
      if (kind === 'mystery' && !scannedBeforeChoice(this.g, src)) kind = 'normal';
      this.enqueue(src, color, kind);
      e.count++;
      e.nextT += curve.gap * (0.9 + rngNext(e.rng) * 0.3);
    }
  }
}

/** The exit a junction should take for this parcel (used by the autopilot / hints). */
export function wantedExit(sim: Sim, nodeId: string, p: Parcel): number {
  return bestExit(sim.g, nodeId, p.color, p.kind === 'fragile');
}
