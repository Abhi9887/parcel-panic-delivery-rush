import type { ParcelKind } from './types';

export const BASE_POINTS: Record<ParcelKind, number> = {
  normal: 100,
  express: 150,
  fragile: 150,
  heavy: 120,
  mystery: 150,
};

/** Every 3 consecutive correct deliveries add x0.5, capped at x4. `combo` counts this delivery. */
export function multiplier(combo: number): number {
  return Math.min(4, 1 + Math.floor(combo / 3) * 0.5);
}

/** Points for one correct delivery. Express parcels earn up to +100% for time left. */
export function deliveryPoints(kind: ParcelKind, combo: number, expressFracLeft = 0): number {
  const bonus = kind === 'express' ? Math.round(BASE_POINTS.express * Math.max(0, Math.min(1, expressFracLeft))) : 0;
  return Math.round((BASE_POINTS[kind] + bonus) * multiplier(combo));
}

/** 3 stars for a flawless shift, 2 for one mistake, 1 for surviving. */
export function starsFor(won: boolean, mistakes: number): number {
  if (!won) return 0;
  return mistakes === 0 ? 3 : mistakes === 1 ? 2 : 1;
}
