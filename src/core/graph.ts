import type { BeltDef, Color, LayoutDef, LevelDef, NodeDef, Pt } from './types';

export interface Belt {
  id: number;
  from: string;
  to: string;
  rough: boolean;
  pts: Pt[]; // polyline in grid units, starts at `from` node, ends at `to` node
  cum: number[]; // cumulative length at each point
  length: number;
}

export interface GNode extends NodeDef {
  ins: number[];
  outs: number[];
}

export interface Graph {
  nodes: Map<string, GNode>;
  belts: Belt[];
  /** belt ids ordered downstream-first, so transfers never double-move a parcel */
  order: number[];
  /** dist[nodeId][color] = shortest distance to a truck of that color (any route / safe route) */
  dist: Map<string, Record<string, { any: number; safe: number }>>;
  trucks: Color[];
}

export function beltPoints(nodes: Map<string, NodeDef>, b: BeltDef): Pt[] {
  const a = nodes.get(b.from)!;
  const z = nodes.get(b.to)!;
  return [{ x: a.x, y: a.y }, ...(b.via ?? []), { x: z.x, y: z.y }];
}

/** Returns a list of human-readable problems; empty means the layout is valid. */
export function validateLayout(layout: LayoutDef): string[] {
  const errs: string[] = [];
  const nodes = new Map<string, NodeDef>();
  for (const n of layout.nodes) {
    if (nodes.has(n.id)) errs.push(`duplicate node ${n.id}`);
    nodes.set(n.id, n);
    if (n.x < 0 || n.y < 0 || n.x >= layout.cols || n.y >= layout.rows) errs.push(`node ${n.id} outside grid`);
    if (n.type === 'truck' && !n.color) errs.push(`truck ${n.id} has no color`);
  }
  const seen = new Set<string>();
  const ins = new Map<string, number>();
  const outs = new Map<string, number>();
  for (const b of layout.belts) {
    const key = `${b.from}>${b.to}${JSON.stringify(b.via ?? [])}`;
    if (seen.has(key)) errs.push(`duplicate belt ${key}`);
    seen.add(key);
    if (!nodes.has(b.from) || !nodes.has(b.to)) {
      errs.push(`belt ${key} references a missing node`);
      continue;
    }
    outs.set(b.from, (outs.get(b.from) ?? 0) + 1);
    ins.set(b.to, (ins.get(b.to) ?? 0) + 1);
    const pts = beltPoints(nodes, b);
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      if ((dx !== 0) === (dy !== 0)) errs.push(`belt ${key} segment ${i} must be horizontal or vertical and non-empty`);
    }
  }
  for (const n of layout.nodes) {
    const i = ins.get(n.id) ?? 0;
    const o = outs.get(n.id) ?? 0;
    if (n.type === 'source' && (i !== 0 || o !== 1)) errs.push(`source ${n.id} needs 0 inputs and 1 output`);
    if (n.type === 'truck' && (i < 1 || o !== 0)) errs.push(`truck ${n.id} needs inputs and no outputs`);
    if (n.type === 'scanner' && (i < 1 || o !== 1)) errs.push(`scanner ${n.id} needs inputs and exactly 1 output`);
    if (n.type === 'junction' && (i < 1 || o < 1 || o > 3)) errs.push(`junction ${n.id} needs inputs and 1-3 outputs`);
  }
  if (errs.length) return errs;
  // acyclic + every node reachable from a source
  const adj = new Map<string, string[]>();
  for (const b of layout.belts) adj.set(b.from, [...(adj.get(b.from) ?? []), b.to]);
  const state = new Map<string, number>(); // 1 visiting, 2 done
  const visit = (id: string): boolean => {
    if (state.get(id) === 1) return false;
    if (state.get(id) === 2) return true;
    state.set(id, 1);
    for (const nx of adj.get(id) ?? []) if (!visit(nx)) return false;
    state.set(id, 2);
    return true;
  };
  for (const n of layout.nodes) if (n.type === 'source' && !visit(n.id)) errs.push('conveyor network contains a loop');
  for (const n of layout.nodes) if (!state.has(n.id)) errs.push(`node ${n.id} is unreachable from any source`);
  return errs;
}

export function buildGraph(layout: LayoutDef): Graph {
  const errs = validateLayout(layout);
  if (errs.length) throw new Error('Invalid layout: ' + errs.join('; '));
  const nodes = new Map<string, GNode>();
  for (const n of layout.nodes) nodes.set(n.id, { ...n, ins: [], outs: [] });
  const belts: Belt[] = layout.belts.map((b, id) => {
    const pts = beltPoints(nodes, b);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.abs(pts[i].x - pts[i - 1].x) + Math.abs(pts[i].y - pts[i - 1].y));
    nodes.get(b.from)!.outs.push(id);
    nodes.get(b.to)!.ins.push(id);
    return { id, from: b.from, to: b.to, rough: !!b.rough, pts, cum, length: cum[cum.length - 1] };
  });
  const trucks = [...new Set(layout.nodes.filter((n) => n.type === 'truck').map((n) => n.color!))];

  // shortest distance to each truck color, memoised over the DAG
  const dist = new Map<string, Record<string, { any: number; safe: number }>>();
  const solve = (id: string): Record<string, { any: number; safe: number }> => {
    const hit = dist.get(id);
    if (hit) return hit;
    const n = nodes.get(id)!;
    const r: Record<string, { any: number; safe: number }> = {};
    for (const c of trucks) r[c] = { any: Infinity, safe: Infinity };
    if (n.type === 'truck') r[n.color!] = { any: 0, safe: 0 };
    for (const bid of n.outs) {
      const b = belts[bid];
      const d = solve(b.to);
      for (const c of trucks) {
        r[c].any = Math.min(r[c].any, b.length + d[c].any);
        if (!b.rough) r[c].safe = Math.min(r[c].safe, b.length + d[c].safe);
      }
    }
    dist.set(id, r);
    return r;
  };
  for (const id of nodes.keys()) solve(id);

  // downstream-first order: belts whose destination is closest to a truck come first
  const depth = new Map<string, number>();
  const dep = (id: string): number => {
    if (depth.has(id)) return depth.get(id)!;
    const n = nodes.get(id)!;
    const d = n.outs.length ? 1 + Math.max(...n.outs.map((b) => dep(belts[b].to))) : 0;
    depth.set(id, d);
    return d;
  };
  const order = belts.map((b) => b.id).sort((a, b) => dep(belts[a].to) - dep(belts[b].to) || a - b);
  return { nodes, belts, order, dist, trucks };
}

/** Which output of a junction leads (shortest) to the given truck color; -1 if none. */
export function bestExit(g: Graph, nodeId: string, color: Color, fragile: boolean): number {
  const n = g.nodes.get(nodeId)!;
  let best = -1;
  let bestD = Infinity;
  n.outs.forEach((bid, i) => {
    const b = g.belts[bid];
    if (fragile && b.rough) return;
    const rest = g.dist.get(b.to)![color];
    const d = b.length + (rest ? (fragile ? rest.safe : rest.any) : Infinity);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** Point at distance `d` along a belt (grid units) plus its heading in radians. */
export function pointOnBelt(b: Belt, d: number): { x: number; y: number; angle: number } {
  const dd = Math.max(0, Math.min(b.length, d));
  let i = 1;
  while (i < b.cum.length - 1 && b.cum[i] < dd) i++;
  const a = b.pts[i - 1];
  const z = b.pts[i];
  const segLen = b.cum[i] - b.cum[i - 1];
  const t = segLen ? (dd - b.cum[i - 1]) / segLen : 0;
  return { x: a.x + (z.x - a.x) * t, y: a.y + (z.y - a.y) * t, angle: Math.atan2(z.y - a.y, z.x - a.x) };
}

/** Validates spawn data against the graph (reachability, fragile safety, mystery scanning). */
export function validateLevel(level: LevelDef): string[] {
  const errs = validateLayout(level);
  if (errs.length) return errs;
  const g = buildGraph(level);
  for (const s of level.spawns) {
    const src = g.nodes.get(s.source);
    if (!src || src.type !== 'source') {
      errs.push(`spawn at ${s.t} uses unknown source ${s.source}`);
      continue;
    }
    const d = g.dist.get(s.source)![s.color];
    if (!d || d.any === Infinity) errs.push(`spawn at ${s.t}: no ${s.color} truck reachable from ${s.source}`);
    else if (s.kind === 'fragile' && d.safe === Infinity) errs.push(`spawn at ${s.t}: no safe route for fragile ${s.color}`);
    if (s.kind === 'mystery' && !scannedBeforeChoice(g, s.source)) errs.push(`spawn at ${s.t}: mystery source ${s.source} is not scanned before a choice`);
  }
  return errs;
}

/** True if every path from the source hits a scanner before any player-controlled junction. */
export function scannedBeforeChoice(g: Graph, from: string): boolean {
  let id = from;
  for (let guard = 0; guard < 100; guard++) {
    const n = g.nodes.get(id)!;
    if (n.type === 'scanner') return true;
    if (n.type === 'truck' || n.outs.length !== 1) return false;
    id = g.belts[n.outs[0]].to;
  }
  return false;
}
