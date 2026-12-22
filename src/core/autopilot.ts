import { Sim, wantedExit, HEAVY_FACTOR, STEP } from './sim';

/**
 * Perfect-information bot used by tests to prove levels are solvable.
 * Before each step it points every junction at the exit needed by the
 * parcel that will reach it next.
 */
export function autopilot(sim: Sim): void {
  const s = sim.state;
  for (const id of Object.keys(s.junctions)) {
    const node = sim.g.nodes.get(id)!;
    let best: { eta: number; out: number } | null = null;
    for (const p of s.parcels) {
      if (!node.ins.includes(p.belt)) continue;
      const b = sim.g.belts[p.belt];
      const eta = (b.length - p.pos) / (s.speed * (p.kind === 'heavy' ? HEAVY_FACTOR : 1));
      if (!best || eta < best.eta) best = { eta, out: wantedExit(sim, id, p) };
    }
    if (best && best.out >= 0) sim.setJunction(id, best.out);
  }
}

export interface RunReport {
  result: 'won' | 'lost' | 'timeout';
  mistakes: number;
  score: number;
  time: number;
  /** smallest time between two parcels passing one junction through different exits */
  minSwitchGap: number;
}

/** Plays a whole level with the autopilot. */
export function runAutopilot(sim: Sim, maxTime = 400): RunReport {
  const lastPass = new Map<string, { t: number; out: number }>();
  let minGap = Infinity;
  while (sim.state.result === 'playing' && sim.state.t < maxTime) {
    autopilot(sim);
    sim.step(STEP);
    for (const e of sim.takeEvents()) {
      if (e.type !== 'pass') continue;
      const prev = lastPass.get(e.node);
      if (prev && prev.out !== e.out) minGap = Math.min(minGap, e.t - prev.t);
      lastPass.set(e.node, { t: e.t, out: e.out });
    }
  }
  const s = sim.state;
  return { result: s.result === 'playing' ? 'timeout' : s.result, mistakes: s.mistakes, score: s.score, time: s.t, minSwitchGap: minGap };
}
