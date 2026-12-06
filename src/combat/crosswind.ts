/**
 * Crosswind (#1398, level 9's special mechanic): gusts that cross the ride and bend every shot downwind (pure, unit-tested;
 * no three.js / React imports). A level lists its gusts (`LevelConfig.crosswind`); while one blows, a bullet drifts across
 * the view by `driftAt` of the distance it has flown, so the farther the target the more the player leads into the wind.
 */

/** One gust on the level timer's seconds: it rises, holds and falls inside [start, end]. */
export interface Gust {
  start: number
  end: number
  /** Which way it blows across the view: +1 to the right, -1 to the left. */
  dir: 1 | -1
  /** 0..1 of the full bend (`CROSSWIND.capAngle`). */
  strength: number
}

export const CROSSWIND = {
  /** Seconds a gust takes to rise to full and to fall away: the rise is the tell before the bend is worth leading. */
  rampSeconds: 1,
  /**
   * The bend's angle at full strength, radians off the aim, reached at `fullDistance` and held past it: ~54 px of a 720 px
   * view at the game's 75° fov, a crosshair (36 px across) and a half of lead on the farthest target in reach.
   */
  capAngle: 0.11,
  /** World units: the bend's angle grows with distance up to here (the tracer's reach), so a near target barely needs lead. */
  fullDistance: 140,
} as const

/** The gust's strength at `t` (0 outside every gust), signed by its direction: -1..1. */
export function gustAt(gusts: readonly Gust[] | undefined, t: number): number {
  if (!gusts) return 0
  for (let i = 0; i < gusts.length; i++) {
    const g = gusts[i]
    if (t <= g.start || t >= g.end) continue
    const ramp = Math.min(CROSSWIND.rampSeconds, (g.end - g.start) / 2)
    const edge = Math.min(t - g.start, g.end - t) / ramp
    return g.dir * g.strength * smooth(Math.min(1, edge))
  }
  return 0
}

/** The index of the gust blowing at `t`, or -1. */
export function gustIndexAt(gusts: readonly Gust[] | undefined, t: number): number {
  if (!gusts) return -1
  for (let i = 0; i < gusts.length; i++) if (t > gusts[i].start && t < gusts[i].end) return i
  return -1
}

/**
 * How far (world units, across the view downwind) a shot has drifted after flying `distance` in a gust of `wind`
 * (`gustAt`'s signed strength; its sign is ignored here). The angle off the aim grows with distance up to
 * `CROSSWIND.fullDistance` and is capped there, so the drift is a parabola that straightens into a line.
 */
export function bendAt(distance: number, wind: number): number {
  const d = Math.max(0, distance)
  return d * Math.abs(wind) * CROSSWIND.capAngle * Math.min(1, d / CROSSWIND.fullDistance)
}

/**
 * "Read the Wind!" (#1398): a kill pays its bonus when a gust carried the shot onto the target, that is the straight
 * line it was aimed along misses the target's hit sphere (`straightMiss`, the line's closest approach to the centre)
 * while the bent one hit. A shot aimed straight at a near target, the bend inside its radius, pays nothing extra.
 */
export function readsTheWind(wind: number, straightMiss: number, radius: number): boolean {
  return wind !== 0 && straightMiss >= radius
}

/** `bendAt` signed by the wind's direction: the drift across the view, + right (`gustAt`'s sign). */
export function driftAt(distance: number, wind: number): number {
  return Math.sign(wind) * bendAt(distance, wind)
}

/**
 * An assisted shot's read (#1473): aim assist snaps a tap onto the target's lead, so the kill reads the wind only when the
 * tap itself led, landing upwind of the target's edge. `upwindPx`: how far upwind of the target's centre the tap was
 * (negative downwind); `radiusPx`: the target's radius on screen.
 */
export function tapLedTheWind(upwindPx: number, radiusPx: number): boolean {
  return upwindPx >= radiusPx
}

function smooth(x: number): number {
  return x * x * (3 - 2 * x)
}
