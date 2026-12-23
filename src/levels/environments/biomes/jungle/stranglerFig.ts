/**
 * The strangler fig level 8's lift climbs through (#2421), pure: two braids of stems by the rails, three storeys of leaves
 * on their boughs, each bough slung over the car, and a rope walk below the first. `stranglerFig.test.ts` holds it
 * to the shipped track.
 */
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { besideRails, type Prop, type Vec3, type VineGate } from './jungleLayout'

/**
 * Arc distances up the lift: the two trunks, each storey's hole in the leaves and the rope walk. Between the trunks the
 * lift stays clear below its rails: the Temple Guardian's chest glyphs are shot through there in the finale.
 */
export const FIG = { trunks: [830, 1340], storeys: [790, 1140, 1345], walk: 740 } as const
const TRUNK_SIDE = -54
const TRUNK_TOP = 420
const STEMS = 5
const JOINTS = 9
/** Leaf clumps a storey is given before the ride's way through is cleared, and what they keep off the rails. */
const CLUMPS = 26
const CLEAR = 18

export interface StranglerFig extends VineGate {
  limbs: [Vec3, Vec3, number][]
  leaves: Prop[]
}

export function stranglerFig(track: ArcTable, groundFn: HeightFunction): StranglerFig {
  const rng = createRng(2421)
  const at = (s: number, side: number, up: number) => besideRails(track, s, side, up)
  const limbs: StranglerFig['limbs'] = []
  const leaves: Prop[] = []
  const strands: VineGate['strands'] = []
  const feet = FIG.trunks.map((s) => at(s, TRUNK_SIDE, 0))

  for (const foot of feet) {
    const ground = groundFn(foot.x, foot.z) - 8
    const stem = (k: number, joint: number): Vec3 => {
      const u = joint / JOINTS
      const a = (k / STEMS) * Math.PI * 2 + u * 5
      const r = 13 + 34 * (1 - u) ** 8
      return { x: foot.x + Math.cos(a) * r, y: ground + (TRUNK_TOP - ground) * u, z: foot.z + Math.sin(a) * r }
    }
    for (let k = 0; k < STEMS; k++) for (let j = 0; j < JOINTS; j++) limbs.push([stem(k, j), stem(k, j + 1), 12])
  }

  FIG.storeys.forEach((s, i) => {
    const rails = at(s, 0, 0).y
    const bough = [{ ...feet[i >> 1], y: rails - 10 }, at(s, -62, 27), at(s + 8, 50, 31), at(s + 40, 150, 50)]
    for (let k = 1; k < bough.length; k++) limbs.push([bough[k - 1], bough[k], 10 - k * 1.5])
    for (const side of [-46, -28, 24, 40]) strands.push([at(s, side, 28), at(s, side, -9)])
    for (let k = 0; k < CLUMPS; k++) {
      const a = rng() * Math.PI * 2
      const d = 35 + rng() * 125
      const scale = 24 + rng() * 20
      const side = Math.sin(a) * d
      const p = { ...at(s + Math.cos(a) * d, side, 0), yaw: a, scale }
      const up = rails + 20 + rng() * 30 - p.y
      if (up < 0 || Math.hypot(side, up + scale * 0.55) < scale * 1.2 + CLEAR) continue
      p.y += up
      leaves.push(p)
    }
  })

  const ropes = [-5, 5].map((along) =>
    Array.from({ length: 13 }, (_, k) => {
      const u = k / 6 - 1
      return at(FIG.walk + along, u * 95, 24 + 22 * u * u)
    }),
  )
  for (let k = 0; k < 13; k++) limbs.push([ropes[0][k], ropes[1][k], 2])
  const giants = [-95, 95].map((side) => {
    const p = at(FIG.walk, side, 0)
    const y = groundFn(p.x, p.z) - 4
    return { ...p, y, yaw: side, scale: p.y - y + 80 }
  }) as [Prop, Prop]
  return { giants, ropes, strands, limbs, leaves }
}
