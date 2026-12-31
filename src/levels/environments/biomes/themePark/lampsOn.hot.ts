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
