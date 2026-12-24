/**
 * Enemies that slip away (#1059): once the rider has one in sight (within `near`, ahead of its look) it stays `linger` s,
 * then goes over `goS` (`distance` units: into the snow, under the sand, up out of the frame) and is gone, unscored. One
 * left too long is a lost score, not one that waits to be shot. Ages are game seconds since the rider first had it in
 * sight (a pause holds them).
 */
export interface SlipAway {
  near: number
  /** Cosine off the rider's look within which it counts as seen. */
  seenCos: number
  linger: number
  goS: number
  distance: number
  /** Goes at once when the boss falls, seen or not (#1365: level 2's run ends on the scorpion's kill, not on crows flying back). */
  scatters?: boolean
}

/** Level 4's snowmen sink into the snow, past the tallest (the brute, ~1.8x the snowman model); with the Yeti down, the last cliffs' too, so its fall ends the run (#2512). */
export const SNOW_SINK: SlipAway = { near: 1300, seenCos: 0.7, linger: 5, goS: 0.8, distance: 220, scatters: true }

/** Level 2's scorpions burrow into the sand, past the tip of the tail (~70 at its scale of 8). */
export const SAND_BURROW: SlipAway = { near: 1300, seenCos: 0.7, linger: 3.5, goS: 0.6, distance: 120 }

/** Level 2's crows climb out of the top of the frame, seen from further than the others (#1059: a V that stays far off,
 *  edge-on, is a bunch in one aim-assist circle through the boss fight). */
export const CROW_FLEE: SlipAway = { near: 2600, seenCos: 0.7, linger: 2.5, goS: 1.2, distance: 900, scatters: true }

/** Level 8's toucans climb out of the top of the frame. */
export const TOUCAN_FLEE: SlipAway = { near: 1500, seenCos: 0.7, linger: 3, goS: 1.2, distance: 900 }

/** Level 4's skuas climb out of the top of the frame, past the chain lift's sky: the toucan's timing on purpose, its own name to tune apart. */
export const SKUA_FLEE: SlipAway = TOUCAN_FLEE

/** Level 5's embers rise on the heat out of the top of the frame (#1059). */
export const EMBER_RISE: SlipAway = { near: 1300, seenCos: 0.7, linger: 6, goS: 1.2, distance: 900 }

/** Level 5's drakes climb out of the top of the frame. */
export const DRAKE_FLEE: SlipAway = { near: 1500, seenCos: 0.7, linger: 6, goS: 1.2, distance: 900 }

/** Level 5's imps and golems sink back into the lava crust, past the golem's head (~70 at its scale). */
export const LAVA_SINK: SlipAway = { near: 1300, seenCos: 0.7, linger: 4, goS: 0.8, distance: 120 }

/** Level 7's hover drones climb out of the street canyon, over the towers and out of the top of the frame. */
export const DRONE_FLEE: SlipAway = { near: 1500, seenCos: 0.7, linger: 4, goS: 1.2, distance: 900 }

/** Level 7's billboard bots drop through the street (a manhole), past the top of the sign on their back (~60 at their scale of 8). */
export const STREET_DROP: SlipAway = { near: 1300, seenCos: 0.7, linger: 3.5, goS: 0.6, distance: 90 }

/** How far it has gone: 0 while it stays, easing in so it starts slowly, then goes. */
export function slipOffset(s: SlipAway, seen: number): number {
  const u = (seen - s.linger) / s.goS
  if (u <= 0) return 0
  return s.distance * Math.min(1, u * u)
}

/** When it counts as first seen (-1: not yet) once the boss has fallen (`bossDown`): a `scatters` one starts going at `time`. */
export function scatterSeenAt(s: SlipAway, seenAt: number, time: number, bossDown: boolean): number {
  if (!bossDown || !s.scatters) return seenAt
  const t = time - s.linger
  return seenAt < 0 || seenAt > t ? t : seenAt
}

export function slipped(s: SlipAway, seen: number): boolean {
  return seen >= s.linger + s.goS
}

/** One enemy's slip-away clock: when the rider first had it in sight (-1: not yet) and the last frame it was stepped. */
export interface SlipClock {
  seenAt: number
  lastAt: number
}

/**
 * Steps `c` to `time` and returns how far it has gone, or -1 once it is gone. `sighted`: the rider has it in sight now
 * (only read while it is unseen). While `hold` its clock stops and it stays; a `scatters` one goes once `bossDown`.
 */
export function slipStep(s: SlipAway, c: SlipClock, time: number, sighted: boolean, bossDown: boolean, hold: boolean): number {
  const held = time - c.lastAt
  c.lastAt = time
  if (hold) {
    if (c.seenAt >= 0) c.seenAt += held
    return 0
  }
  c.seenAt = scatterSeenAt(s, c.seenAt, time, bossDown)
  if (c.seenAt < 0) {
    if (!sighted) return 0
    c.seenAt = time
  }
  const seen = time - c.seenAt
  return slipped(s, seen) ? -1 : slipOffset(s, seen)
}

/** Level 9's kite raiders catch the wind and climb out of the top of the frame. */
export const KITE_FLEE: SlipAway = { near: 1500, seenCos: 0.7, linger: 2.5, goS: 1.2, distance: 900 }

/** Level 9's storm puffs drift a little longer than the kites, then billow up out of the top of the frame. */
export const PUFF_FLEE: SlipAway = { near: 1500, seenCos: 0.7, linger: 3, goS: 1.4, distance: 900 }

/** Level 9's sky mantas glide a while once seen, then sink back down through the hole in the clouds, out of the bottom of the frame. */
export const MANTA_SINK: SlipAway = { near: 1600, seenCos: 0.7, linger: 4, goS: 1.6, distance: 700 }
