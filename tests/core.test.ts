import { describe, expect, it } from 'vitest';
import { buildGraph, validateLayout, validateLevel, bestExit } from '../src/core/graph';
import { LEVELS, LAYOUTS, ENDLESS_LEVEL } from '../src/core/levels';
import { Sim, STEP, SPACING, type SimEvent } from '../src/core/sim';
import { runAutopilot } from '../src/core/autopilot';
import { deliveryPoints, multiplier, starsFor } from '../src/core/scoring';
import type { LevelDef } from '../src/core/types';

const level = (over: Partial<LevelDef>): LevelDef => ({ ...LAYOUTS.A, id: 99, name: 't', speed: 2, lives: 3, spawns: [], ...over });

function runFor(sim: Sim, seconds: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    sim.step(STEP);
    events.push(...sim.takeEvents());
  }
  return events;
}

describe('layout validation', () => {
  it('accepts every built-in layout', () => {
    for (const [name, l] of Object.entries(LAYOUTS)) expect(validateLayout(l), name).toEqual([]);
  });
  it('rejects diagonal belts, loops, missing nodes and bad node degrees', () => {
    const base = LAYOUTS.A;
    expect(validateLayout({ ...base, belts: [...base.belts.slice(0, 2), { from: 'J1', to: 'TB' }] }).join()).toMatch(/horizontal or vertical/);
    expect(validateLayout({ ...base, belts: [...base.belts, { from: 'J1', to: 'NOPE' }] }).join()).toMatch(/missing node/);
    expect(validateLayout({ ...base, belts: base.belts.slice(0, 2) }).join()).toMatch(/truck TB/);
    const loop = {
      cols: 6,
      rows: 3,
      nodes: [
        { id: 'S', type: 'source' as const, x: 0, y: 1 },
        { id: 'A', type: 'junction' as const, x: 2, y: 1 },
        { id: 'B', type: 'junction' as const, x: 4, y: 1 },
        { id: 'T', type: 'truck' as const, x: 5, y: 1, color: 'red' as const },
      ],
      belts: [
        { from: 'S', to: 'A' },
        { from: 'A', to: 'B' },
        { from: 'B', to: 'A', via: [{ x: 4, y: 0 }, { x: 2, y: 0 }] },
        { from: 'B', to: 'T' },
      ],
    };
    expect(validateLayout(loop).join()).toMatch(/loop/);
  });
  it('flags unsolvable spawns', () => {
    expect(validateLevel(level({ spawns: [{ t: 1, source: 'S', color: 'green', kind: 'normal' }] })).join()).toMatch(/no green truck/);
    const rough = { ...LAYOUTS.A, belts: LAYOUTS.A.belts.map((b) => ({ ...b, rough: true })) };
    expect(validateLevel(level({ ...rough, spawns: [{ t: 1, source: 'S', color: 'red', kind: 'fragile' }] })).join()).toMatch(/safe route/);
    expect(validateLevel(level({ spawns: [{ t: 1, source: 'S', color: 'red', kind: 'mystery' }] })).join()).toMatch(/not scanned/);
  });
});

describe('routing', () => {
  it('follows the junction setting at the moment of arrival', () => {
    const sim = new Sim(buildGraph(LAYOUTS.A), level({ spawns: [{ t: 0.1, source: 'S', color: 'blue', kind: 'normal' }] }));
    runFor(sim, 1);
    sim.toggle('J1'); // now points to blue
    const ev = runFor(sim, 10);
    expect(ev.filter((e) => e.type === 'deliver')).toHaveLength(1);
    expect(sim.state.result).toBe('won');
    expect(sim.state.mistakes).toBe(0);
  });
  it('wrong truck costs a life and resets combo', () => {
    const sim = new Sim(
      buildGraph(LAYOUTS.A),
      level({
        spawns: [
          { t: 0.1, source: 'S', color: 'red', kind: 'normal' },
          { t: 2, source: 'S', color: 'blue', kind: 'normal' },
        ],
      }),
    );
    const ev = runFor(sim, 15);
    expect(ev.filter((e) => e.type === 'deliver')).toHaveLength(1);
    expect(ev.filter((e) => e.type === 'mistake')).toHaveLength(1);
    expect(sim.state.lives).toBe(2);
    expect(sim.state.combo).toBe(0);
  });
  it('toggle cycles through outputs and ignores non-junctions', () => {
    const sim = new Sim(buildGraph(LAYOUTS.B), level({ ...LAYOUTS.B }));
    expect(sim.toggle('S')).toBe(false);
    sim.toggle('J1');
    sim.toggle('J1');
    expect(sim.state.junctions.J1).toBe(2);
    sim.toggle('J1');
    expect(sim.state.junctions.J1).toBe(0);
  });
  it('bestExit avoids rough belts for fragile parcels', () => {
    const g = buildGraph(LAYOUTS.F);
    expect(bestExit(g, 'J1', 'blue', false)).toBe(0); // short bumpy belt
    expect(bestExit(g, 'J1', 'blue', true)).toBe(1); // safe detour
  });
});

describe('parcels', () => {
  it('scores each parcel exactly once even when many arrive together', () => {
    const spawns = Array.from({ length: 10 }, (_, i) => ({ t: 0.1 + i * 0.05, source: i % 2 ? 'S1' : 'S2', color: 'blue' as const, kind: 'normal' as const }));
    const sim = new Sim(buildGraph(LAYOUTS.D), { ...LAYOUTS.D, id: 99, name: 't', speed: 3, lives: 20, spawns });
    sim.setJunction('J', 1);
    const ev = runFor(sim, 60);
    const ids = ev.flatMap((e) => (e.type === 'deliver' ? [e.id] : []));
    const overflow = ev.filter((e) => e.type === 'mistake' && e.reason === 'overflow').length;
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length + overflow).toBe(10);
    expect(sim.state.result).toBe('won');
  });
  it('keeps spacing between parcels on a belt and behind heavy parcels', () => {
    const spawns = [
      { t: 0.1, source: 'S', color: 'red' as const, kind: 'heavy' as const },
      { t: 0.6, source: 'S', color: 'red' as const, kind: 'normal' as const },
    ];
    const sim = new Sim(buildGraph(LAYOUTS.A), level({ speed: 3, spawns }));
    for (let i = 0; i < 300; i++) {
      sim.step(STEP);
      for (const b of [0, 1]) {
        const ps = sim.state.parcels.filter((p) => p.belt === b);
        if (ps.length === 2) expect(Math.abs(ps[0].pos - ps[1].pos)).toBeGreaterThanOrEqual(SPACING - 1e-9);
      }
    }
  });
  it('fragile parcels break on bumpy belts', () => {
    const sim = new Sim(buildGraph(LAYOUTS.F), { ...LAYOUTS.F, id: 99, name: 't', speed: 2, lives: 3, spawns: [{ t: 0.1, source: 'S', color: 'blue', kind: 'fragile' }] });
    const ev = runFor(sim, 20);
    expect(ev.some((e) => e.type === 'mistake' && e.reason === 'broken')).toBe(true);
  });
  it('express parcels expire', () => {
    const sim = new Sim(buildGraph(LAYOUTS.A), level({ speed: 2, spawns: [{ t: 0.1, source: 'S', color: 'red', kind: 'express' }] }));
    runFor(sim, 0.2);
    sim.state.speed = 0.05; // crawl so the timer runs out
    const ev = runFor(sim, 60);
    expect(ev.some((e) => e.type === 'mistake' && e.reason === 'expired')).toBe(true);
  });
  it('mystery parcels are revealed at the scanner', () => {
    const sim = new Sim(buildGraph(LAYOUTS.G), { ...LAYOUTS.G, id: 99, name: 't', speed: 2, lives: 3, spawns: [{ t: 0.1, source: 'S1', color: 'blue', kind: 'mystery' }] });
    sim.setJunction('J', 1);
    const ev = runFor(sim, 20);
    expect(ev.some((e) => e.type === 'scan')).toBe(true);
    expect(sim.state.delivered).toBe(1);
  });
  it('loses after the last life', () => {
    const spawns = Array.from({ length: 3 }, (_, i) => ({ t: 0.1 + i * 2, source: 'S', color: 'blue' as const, kind: 'normal' as const }));
    const sim = new Sim(buildGraph(LAYOUTS.A), level({ spawns }));
    runFor(sim, 30);
    expect(sim.state.result).toBe('lost');
    expect(sim.state.lives).toBe(0);
  });
  it('a full source overflows and costs a life', () => {
    const spawns = Array.from({ length: 6 }, (_, i) => ({ t: 0.1 + i * 0.01, source: 'S', color: 'red' as const, kind: 'normal' as const }));
    const sim = new Sim(buildGraph(LAYOUTS.A), level({ lives: 9, spawns }));
    const ev = runFor(sim, 1);
    expect(ev.some((e) => e.type === 'mistake' && e.reason === 'overflow')).toBe(true);
  });
  it('snapshot/restore rewinds the whole state', () => {
    const sim = new Sim(buildGraph(ENDLESS_LEVEL), ENDLESS_LEVEL, { endlessSeed: 1 });
    runFor(sim, 5);
    const snap = sim.snapshot();
    runFor(sim, 10);
    sim.restore(snap);
    expect(sim.state.t).toBeCloseTo(snap.t);
    expect(sim.state.parcels.map((p) => p.id)).toEqual(snap.parcels.map((p) => p.id));
    expect(sim.state.endless).toEqual(snap.endless);
  });
});

describe('scoring', () => {
  it('combo multiplier grows every 3 and caps at x4', () => {
    expect(multiplier(1)).toBe(1);
    expect(multiplier(3)).toBe(1.5);
    expect(multiplier(6)).toBe(2);
    expect(multiplier(100)).toBe(4);
    expect(deliveryPoints('normal', 3)).toBe(150);
    expect(deliveryPoints('express', 1, 1)).toBe(300);
  });
  it('stars', () => {
    expect(starsFor(true, 0)).toBe(3);
    expect(starsFor(true, 1)).toBe(2);
    expect(starsFor(true, 2)).toBe(1);
    expect(starsFor(false, 0)).toBe(0);
  });
});

describe('campaign', () => {
  it('has 20 levels', () => expect(LEVELS).toHaveLength(20));
  for (const lv of LEVELS) {
    it(`level ${lv.id} "${lv.name}" is valid and solvable at human pace`, () => {
      expect(validateLevel(lv)).toEqual([]);
      const rep = runAutopilot(new Sim(buildGraph(lv), lv));
      expect(rep.result).toBe('won');
      expect(rep.mistakes).toBe(0);
      // a human needs time between two different settings of one junction
      expect(rep.minSwitchGap).toBeGreaterThanOrEqual(0.35);
      // a shift lasts roughly 30-60 seconds
      expect(rep.time).toBeGreaterThanOrEqual(28);
      expect(rep.time).toBeLessThanOrEqual(70);
    });
  }
});

describe('endless', () => {
  for (const seed of [1, 2, 3]) {
    it(`seed ${seed} generates solvable parcels for 3 minutes`, () => {
      const sim = new Sim(buildGraph(ENDLESS_LEVEL), ENDLESS_LEVEL, { endlessSeed: seed });
      const rep = runAutopilot(sim, 180);
      expect(rep.result).toBe('timeout'); // still alive
      expect(sim.state.mistakes).toBe(0);
      expect(sim.state.delivered).toBeGreaterThan(80);
    });
  }
  it('difficulty ramps up', () => {
    const a = Sim.endlessCurve(0, 1.8);
    const b = Sim.endlessCurve(200, 1.8);
    expect(b.speed).toBeGreaterThan(a.speed);
    expect(b.gap).toBeLessThan(a.gap);
    expect(b.kinds.length).toBe(5);
  });
});
