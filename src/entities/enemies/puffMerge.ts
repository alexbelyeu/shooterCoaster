/**
 * Thunderheads (#1401, level 9's `merge` waves, `StormPuff.tsx`): a wave's storm puffs drift together in threes, faster on
 * a gust, and three that touch merge into a thunderhead that throws bolts past the car. Pure, in world units and game
 * seconds; the per-frame calls (`stepFlock`, `pulledTo`, `stormRise`, `boltsBy`, `boltPass`) allocate nothing.
 */
import type { EnemyWave } from '@/types/level'
import { SCORE_VALUES } from '@/levels/scoring'
import type { Flock, P3, Role, Three } from './puffFlock'

export { createFlock, type Flock, type P3, type Role, type Three } from './puffFlock'


/**
 * A thunderhead shot down (#1401, `entities/enemies/puffMerge.ts`): three storm puffs of a `merge` wave that drifted
 * together, worth more than the three it ate: the puff's points (`SCORE_VALUES.stormPuff`) plus `bonus`, with its popup's label, after `hits` hits.
 * A wave forms at most `perWave` of them; `maxScore` counts every one shot (`thunderheadBonus`).
 */
export const THUNDERHEAD = { bonus: 55, label: 'Thunderhead!', hits: 4, perWave: 2 } as const

/** How many thunderheads a wave can form: up to `THUNDERHEAD.perWave` threes of a `merge` wave's puffs. */
export function thunderheadCount(wave: Pick<EnemyWave, 'count' | 'merge' | 'type'>): number {
  return wave.merge && wave.type === 'stormPuff' ? Math.min(THUNDERHEAD.perWave, Math.floor(wave.count / 3)) : 0
}

/** What thunderheads add to `maxScore` over the puffs they ate: each pays its bonus but is one kill for three. */
export function thunderheadBonus(waves: readonly Pick<EnemyWave, 'count' | 'merge' | 'type'>[]): number {
  const gain = THUNDERHEAD.bonus - 2 * SCORE_VALUES.stormPuff
  return waves.reduce((n, w) => n + thunderheadCount(w) * gain, 0)
}

/**
 * The pull: `formS` s after the wave's first puff arrives, up to `THUNDERHEAD.perWave` threes are chosen, nearest
 * neighbours first, each puff no further than `reach` from its three's centre. A three drifts together over `seconds` s
 * in still air, `gust` times faster again in a full gust, and touches when each puff is `touch` from the centre.
 */
export const PULL = { formS: 0.6, reach: 700, seconds: 3.2, gust: 1.5, touch: 45 } as const

/**
 * The thunderhead: the three swell into one over `swellS` s, `scale` times a puff and `radius` times its hit radius. It
 * stops fleeing and rumbles for `lifeS` s, then rises `rise` units out of the frame over `goS` s, unscored.
 */
export const STORM = { swellS: 0.8, scale: 2.2, radius: 2, lifeS: 9, goS: 1.6, rise: 900 } as const

/**
 * Its bolts, `first` s after the swell and every `period` s after (alternating sides), each shown `showS` s: aimed `side`
 * units to one side of the camera and `drop` below it, running `overshoot` past, so it passes the car and never hits
 * it. Each one flashes the screen and jolts the camera (`trauma`: amount, ms).
 */
export const BOLT = { first: 1.2, period: 2.8, showS: 0.3, side: 85, drop: 25, overshoot: 260, trauma: [0.3, 260] } as const

/** Adds a puff that has arrived at its slot (once; again returns its index). */
export function joinFlock(flock: Flock, id: string, at: P3, t: number): number {
  const known = flock.ids.indexOf(id)
  if (known >= 0) return known
  if (flock.firstAt < 0) flock.firstAt = t
  flock.ids.push(id)
  flock.spawns.push({ x: at.x, y: at.y, z: at.z })
  flock.threeOf.push(-1)
  return flock.ids.length - 1
}

function dist(a: P3, b: P3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

/** Chooses the threes: repeatedly the tightest three left (least summed spacing) whose members all sit within `reach` of its centre. */
export function formThrees(flock: Flock, most: number = THUNDERHEAD.perWave): void {
  const s = flock.spawns
  const n = s.length
  while (flock.threes.length < most) {
    let best: [number, number, number] | null = null
    let bestSpan = Infinity
    for (let i = 0; i < n; i++) {
      if (flock.threeOf[i] >= 0) continue
      for (let j = i + 1; j < n; j++) {
        if (flock.threeOf[j] >= 0) continue
        for (let k = j + 1; k < n; k++) {
          if (flock.threeOf[k] >= 0) continue
          const span = dist(s[i], s[j]) + dist(s[j], s[k]) + dist(s[i], s[k])
          if (span >= bestSpan) continue
          const c = centreOf(s[i], s[j], s[k])
          if (dist(c, s[i]) > PULL.reach || dist(c, s[j]) > PULL.reach || dist(c, s[k]) > PULL.reach) continue
          best = [i, j, k]
          bestSpan = span
        }
      }
    }
    if (!best) break
    const centre = centreOf(s[best[0]], s[best[1]], s[best[2]])
    // The host is the one nearest the centre: it moves least, so the thunderhead grows where a puff already was.
    best.sort((a, b) => dist(s[a], centre) - dist(s[b], centre))
    for (const m of best) flock.threeOf[m] = flock.threes.length
    flock.threes.push({ members: best, centre, pull: 0, broken: false, mergedAt: -1 })
  }
  flock.formed = true
}

function centreOf(a: P3, b: P3, c: P3): P3 {
  return { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 }
}

/**
 * Advances the flock to game second `t` (once per frame however many members ask) under a gust of `gust` (`gustAt`,
 * signed; only its strength counts): chooses the threes once the wave is in, then drifts each whole one together.
 */
export function stepFlock(flock: Flock, t: number, gust: number): void {
  if (flock.firstAt < 0 || t <= flock.lastT) return
  if (!flock.formed) {
    if (t - flock.firstAt >= PULL.formS) formThrees(flock)
    flock.lastT = t
    return
  }
  const dt = t - flock.lastT
  flock.lastT = t
  const rate = (1 + PULL.gust * Math.abs(gust)) / PULL.seconds
  for (const three of flock.threes) {
    if (three.broken || three.mergedAt >= 0) continue
    three.pull = Math.min(1, three.pull + dt * rate)
    if (three.pull >= 1) three.mergedAt = t
  }
}

/** A member was shot or got away: its three, not yet touching, never merges. */
export function loseMember(flock: Flock, index: number): void {
  const g = flock.threeOf[index]
  if (g >= 0 && flock.threes[g].mergedAt < 0) flock.threes[g].broken = true
}

export function roleOf(flock: Flock, index: number): Role {
  const g = flock.threeOf[index]
  if (g < 0) return 'free'
  const three = flock.threes[g]
  if (three.broken) return 'free'
  if (three.mergedAt < 0) return 'pulling'
  return three.members[0] === index ? 'host' : 'eaten'
}

/** The member's three, or null. */
export function threeOf(flock: Flock, index: number): Three | null {
  const g = flock.threeOf[index]
  return g < 0 ? null : flock.threes[g]
}

/** 0..1 of the swell into a thunderhead, `t` game seconds. */
export function swellAt(three: Three, t: number): number {
  return three.mergedAt < 0 ? 0 : Math.min(1, (t - three.mergedAt) / STORM.swellS)
}

/**
 * Where the member's drift is anchored at game second `t` (into `out`): its slot, pulled towards its three's centre until
 * it sits `touch` from it, then (an eaten one) into the centre as the three swell into one.
 */
export function pulledTo(flock: Flock, index: number, t: number, out: P3): P3 {
  const s = flock.spawns[index]
  const three = threeOf(flock, index)
  out.x = s.x
  out.y = s.y
  out.z = s.z
  if (!three) return out
  const c = three.centre
  const d = dist(s, c)
  if (d < 1e-6) return out
  const ease = three.pull * three.pull * (3 - 2 * three.pull)
  const into = ease * Math.max(0, 1 - PULL.touch / d) + swellAt(three, t) * Math.min(1, PULL.touch / d)
  out.x = s.x + (c.x - s.x) * into
  out.y = s.y + (c.y - s.y) * into
  out.z = s.z + (c.z - s.z) * into
  return out
}

/** How far a thunderhead has risen `since` s after it swelled: 0 while it rumbles, then easing up; -1 once it is gone. */
export function stormRise(since: number): number {
  const u = (since - STORM.lifeS) / STORM.goS
  if (u >= 1) return -1
  return u <= 0 ? 0 : STORM.rise * u * u
}

/** How many bolts a thunderhead has thrown `since` s after it swelled (none once it starts rising). */
export function boltsBy(since: number): number {
  const s = Math.min(since, STORM.lifeS)
  return s < BOLT.first ? 0 : Math.floor((s - BOLT.first) / BOLT.period) + 1
}

/** Bolt `k`'s side of the camera: right (+1) first, then alternating. */
export function boltSide(k: number): 1 | -1 {
  return k % 2 === 0 ? 1 : -1
}

/**
 * Where a bolt from `from` ends (into `out`): past the camera at `cam`, `BOLT.side` to its `side` of the camera's `right`
 * and `BOLT.drop` down its `up` (both unit), squared off the bolt's line so that is its closest approach, then carried
 * `BOLT.overshoot` on. It passes the car and never hits it.
 */
export function boltPass(from: P3, cam: P3, right: P3, up: P3, side: 1 | -1, out: P3): P3 {
  let dx = cam.x - from.x
  let dy = cam.y - from.y
  let dz = cam.z - from.z
  const len = Math.hypot(dx, dy, dz) || 1
  dx /= len
  dy /= len
  dz /= len
  let ox = right.x * BOLT.side * side - up.x * BOLT.drop
  let oy = right.y * BOLT.side * side - up.y * BOLT.drop
  let oz = right.z * BOLT.side * side - up.z * BOLT.drop
  const along = ox * dx + oy * dy + oz * dz
  ox -= dx * along
  oy -= dy * along
  oz -= dz * along
  const k = Math.hypot(BOLT.side, BOLT.drop) / (Math.hypot(ox, oy, oz) || 1)
  // The pass point, then on along the line through it from the cloud.
  const px = cam.x + ox * k
  const py = cam.y + oy * k
  const pz = cam.z + oz * k
  const on = BOLT.overshoot / (Math.hypot(px - from.x, py - from.y, pz - from.z) || 1)
  out.x = px + (px - from.x) * on
  out.y = py + (py - from.y) * on
  out.z = pz + (pz - from.z) * on
  return out
}
