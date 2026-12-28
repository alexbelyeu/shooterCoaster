import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import { dot, sub, type Vec3 } from '@/utils/vec3'
import type { EnemyType } from '@/types/level'
import { maxReadableDistance } from '../enemies/enemyReadability'
import { LOOK_EVERY_S, WIDE_TANS, bestOf, stretchCost, type NarrowView, type OnScreen } from './narrowView'
import { inFrustum, indexAhead, riderFrame, terrainClear, underDeck, type RiderFrame } from './riderView'
import { ENTRY_SECONDS, type RideAhead } from './rideAhead'
import type { SpotClearer } from './placementBounds'

/** What a wave's spots are judged in the rider's sight by. */
export interface WaveSight {
  table: ArcTable
  riderIndex: number
  type: EnemyType
  groundFn: HeightFunction
  ride: RideAhead
  /** Moves an air member's spot out of the world's buildings (`BiomeDefinition.clearAir`). */
  clearAir?: SpotClearer
  /** The screen's, when it is too narrow to see the wave as laid out. */
  narrow?: NarrowView
  /** The enemies out already, which a narrow screen's wave is placed round. */
  out?: readonly EnemyOut[]
}

/** Seconds after its wave activates that a spot among buildings is looked at from: in once it has flown in, out as a drone climbs away (`DRONE_FLEE`). */
const CLEAR_LOOKS_S = [1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]

/** The eyes that have a spot in frame `CLEAR_LOOKS_S` after its wave activates (`further` along the ride for a later group), which the biome's buildings may hide it from. */
export function eyesOverTime(
  { table, riderIndex, ride, narrow }: Pick<WaveSight, 'table' | 'riderIndex' | 'ride' | 'narrow'>, reach: number, further = 0,
): (q: Vec3) => Vec3[] {
  const { tanAcross, tanUp } = narrow ?? WIDE_TANS
  const looks = CLEAR_LOOKS_S.map((t) => riderFrame(table, indexAhead(table, riderIndex, further + (ride.riddenAfter?.(t) ?? ride.entry)), ride.trackScale))
  return (q) => looks.filter((look) => inFrustum(look, q, reach, tanAcross, tanUp) && !underDeck(look, q)).map((look) => look.eye)
}

/** How long after a wave's window its last look is. */
const LOOK_PAST_S = 2
/** The wave's own first look: its members are flying in before it. */
const FIRST_LOOK = Math.ceil(ENTRY_SECONDS / LOOK_EVERY_S)

/** An enemy already out as a wave is placed: what a narrow screen's rider shoots besides it. */
export interface EnemyOut {
  position: Vec3
  type: EnemyType
}

/** For each part of a wave (a group, a trackside enemy) in turn, which try leaves the rider the best stretch with the enemies already out and the wave's other parts. */
export function pickInView(
  { table, riderIndex, type, groundFn, ride, clearAir, out = [] }: Pick<WaveSight, 'table' | 'riderIndex' | 'type' | 'groundFn' | 'ride' | 'clearAir' | 'out'>,
  narrow: NarrowView, parts: readonly (readonly (readonly Vec3[])[])[],
): number[] {
  const { riddenAfter, seconds = 0, trackScale, inPlace } = ride
  const looks: RiderFrame[] = []
  for (let t = 0; riddenAfter && t <= seconds + LOOK_PAST_S; t += LOOK_EVERY_S) {
    looks.push(riderFrame(table, indexAhead(table, riderIndex, riddenAfter(t)), trackScale))
  }
  const first = inPlace ? 0 : FIRST_LOOK
  const seenBy = (p: Vec3, of: EnemyType, from: number) => {
    const reach = maxReadableDistance(of)
    return looks.map((look, i): OnScreen | null => {
      if (i < from || !inFrustum(look, p, reach, narrow.tanAcross, narrow.tanUp) || !terrainClear(look.eye, p, groundFn) || clearAir?.hides?.(look.eye, p)) return null
      const d = sub(p, look.eye)
      const depth = dot(d, look.dir)
      return { across: dot(d, look.right) / depth, up: dot(d, look.up) / depth }
    })
  }
  const there = out.map((e) => seenBy(e.position, e.type, 0)).filter((row) => row.some(Boolean))
  const seen = parts.map((tries) => tries.map((spots) => spots.map((p) => seenBy(p, type, first))))
  const chosen = parts.map(() => 0)
  for (let k = 0; k < parts.length; k++) {
    const others = [...there, ...seen.flatMap((tries, j) => (j === k ? [] : tries[chosen[j]]))]
    chosen[k] = bestOf(seen[k].map((rows) => -stretchCost([...others, ...rows], narrow.tanUp)))
  }
  return chosen
}
