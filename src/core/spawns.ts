import { buildGraph, scannedBeforeChoice } from './graph';
import { rngNext, rngPick } from './rng';
import type { Color, LayoutDef, ParcelKind, SpawnDef } from './types';

export interface SpawnPlan {
  seed: number;
  count: number;
  /** seconds between parcels (before jitter) */
  gap: number;
  start?: number;
  jitter?: number;
  /** chance per parcel of each special kind; the rest are normal */
  kinds?: Partial<Record<ParcelKind, number>>;
  /** force these kinds for the first parcels, to introduce a mechanic */
  lead?: ParcelKind[];
}

/**
 * Deterministically builds a parcel schedule that only contains solvable parcels:
 * every color is reachable from its source, fragile parcels have a safe route
 * and mystery parcels pass a scanner before any choice.
 */
export function planSpawns(layout: LayoutDef, plan: SpawnPlan): SpawnDef[] {
  const g = buildGraph(layout);
  const rng = { seed: plan.seed };
  const sources = layout.nodes.filter((n) => n.type === 'source').map((n) => n.id);
  const out: SpawnDef[] = [];
  let t = plan.start ?? 1.5;
  let last: Color | null = null;
  let repeat = 0;
  const lastKind: Record<string, ParcelKind> = {};
  for (let i = 0; i < plan.count; i++) {
    const source = sources.length === 1 ? sources[0] : sources[(i + Math.floor(rngNext(rng) * 2)) % sources.length];
    const reach = g.trucks.filter((c) => g.dist.get(source)![c].any < Infinity);
    let color = rngPick(rng, reach);
    if (color === last && repeat >= 1 && reach.length > 1) color = rngPick(rng, reach.filter((c) => c !== last));
    repeat = color === last ? repeat + 1 : 0;
    last = color;

    let kind: ParcelKind = 'normal';
    if (plan.lead && i < plan.lead.length) kind = plan.lead[i];
    else {
      let r = rngNext(rng);
      for (const [k, p] of Object.entries(plan.kinds ?? {}) as [ParcelKind, number][]) {
        if (r < p) {
          kind = k;
          break;
        }
        r -= p;
      }
    }
    if (kind === 'fragile' && g.dist.get(source)![color].safe === Infinity) {
      const safe = reach.filter((c) => g.dist.get(source)![c].safe < Infinity);
      if (safe.length) color = rngPick(rng, safe);
      else kind = 'normal';
    }
    if (kind === 'mystery' && !scannedBeforeChoice(g, source)) kind = 'normal';
    // an express stuck behind a heavy parcel on the same belt would be unfair
    if (kind === 'express' && lastKind[source] === 'heavy') kind = 'normal';
    lastKind[source] = kind;
    out.push({ t: Math.round(t * 100) / 100, source, color, kind });
    const j = plan.jitter ?? 0.2;
    t += plan.gap * (1 - j + rngNext(rng) * 2 * j);
  }
  return out;
}
