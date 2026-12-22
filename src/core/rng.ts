/** mulberry32: tiny deterministic PRNG. State is a plain number so it can be snapshotted. */
export function rngNext(state: { seed: number }): number {
  let t = (state.seed = (state.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rngPick<T>(state: { seed: number }, arr: readonly T[]): T {
  return arr[Math.floor(rngNext(state) * arr.length)];
}
