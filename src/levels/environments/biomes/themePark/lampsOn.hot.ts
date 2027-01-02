/** The Night Ride's opening (#3240): the midway's lamps come on from the station out, and the great carousel lights as they reach it. */

/** The second it starts to light and how long it takes, and its distance from the station. */
export const CAROUSEL = { at: 2.8, ramp: 0.7, from: 459 } as const

/** How far from the station (units) the lamps are lit at level second `t`: gathering pace, at the carousel as it lights. */
export function lampReach(t: number): number {
  const u = t / CAROUSEL.at
  return (CAROUSEL.from * (u + u * u)) / 2
}

/** How lit the great carousel is at level second `t`, 0 … 1. */
export function carouselLit(t: number): number {
  return Math.min(1, Math.max(0, (t - CAROUSEL.at) / CAROUSEL.ramp))
}

/** The second the giant swing starts to light, on the straight that runs in under it, how long it takes, and when its searchlights are out again, the rider through under it. */
export const SWING = { at: 19.6, ramp: 1, beamsOut: 24.5 } as const

/** How lit the giant swing is at level second `t`, 0 … 1. */
export function swingLit(t: number): number {
  return Math.min(1, Math.max(0, (t - SWING.at) / SWING.ramp))
}

/** How bright its searchlights are at level second `t`, 0 … 1. */
export function beamsLit(t: number): number {
  return Math.min(swingLit(t), Math.max(0, (SWING.beamsOut - t) / SWING.ramp))
}
