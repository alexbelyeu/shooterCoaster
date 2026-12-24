import type { ArcTable } from '@/track/arcLength'
import type { WaveRelease } from '@/entities/spawning/waveRelease'
import { VOLCANO, VOLCANO_SITE, coneCrossings, coneRadius } from '../../volcanoGeometry'

/**
 * Level 5's plug (#1379): a dome of black crust on the cone's inner wall across from the drop tower, three glowing seams
 * on its face. Shoot all three before the car reaches the drop's floor and it blows ("Uncorked!", a bonus); left, it blows
 * on its own there, smaller and with none. Its blow-out starts the eruption (`volcano:uncorked`, `eruption:start`).
 * World units; heights are over the volcano's base.
 */

type Vec3 = { x: number; y: number; z: number }

/**
 * Level 5's drop tower (`infernoTrack.ts`), here so the world's chunk has it without the ride's builder: `r` west of the
 * volcano's axis, its top (where the car stops before the fall, level with the flank's hole) `topUp` over the volcano's
 * base, its floor `floorUp`.
 */
export const INFERNO_TOWER = { x: VOLCANO_SITE.x - 780, z: VOLCANO_SITE.z, topUp: 450, floorUp: 50 } as const

export const PLUG = {
  /** Its centre's height on the wall: a little under the tower's top, so the car falls past it as the eruption bursts out. */
  up: 410,
  /** The dome's radius on the wall, and how far it bulges out of it (a share of the radius). */
  radius: 200,
  bulge: 0.55,
  /** How far the dome's base sits into the rock, so the wall's curve round it leaves no gap. */
  sink: 20,
  /** The seams: their angle off the dome's axis, and the shot's reach round each. */
  seamPolar: 0.7,
  seamHitRadius: 48,
} as const

export const SEAM_COUNT = 3

/** The wall's slope: how far its radius narrows per unit up. */
const SLOPE = (VOLCANO.baseRadius - VOLCANO.topRadius) / VOLCANO.height

/** The plug's facing, out of the wall into the cone: the inner wall's normal across the axis from the tower (down a little, the cone narrowing upward). */
export const PLUG_AXIS: Vec3 = (() => {
  const len = Math.hypot(1, SLOPE)
  const away = Math.sign(VOLCANO_SITE.x - INFERNO_TOWER.x)
  return { x: -away / len, y: -SLOPE / len, z: 0 }
})()

/** The dome's base centre on the wall, the volcano's base at `baseY`: across the axis from the tower, on its line. */
export function plugCentre(baseY: number): Vec3 {
  const away = Math.sign(VOLCANO_SITE.x - INFERNO_TOWER.x)
  return {
    x: VOLCANO_SITE.x + away * coneRadius(PLUG.up) + PLUG_AXIS.x * -PLUG.sink,
    y: baseY + PLUG.up + PLUG_AXIS.y * -PLUG.sink,
    z: INFERNO_TOWER.z,
  }
}

/** The seams on the dome's face, in its frame: one at the top, two below either side (world up projected off the axis). */
export function seamPoints(baseY: number): Vec3[] {
  const c = plugCentre(baseY)
  const a = PLUG_AXIS
  const out = PLUG.radius * PLUG.bulge * Math.cos(PLUG.seamPolar)
  const side = PLUG.radius * Math.sin(PLUG.seamPolar)
  return Array.from({ length: SEAM_COUNT }, (_, i) => {
    const az = Math.PI / 2 + (i * 2 * Math.PI) / SEAM_COUNT
    const cu = Math.sin(az) * side
    const cv = Math.cos(az) * side
// The axis lies in the x-y plane: world up off it is (a.y, -a.x), across it -z.
    return { x: c.x + a.x * out + a.y * cu, y: c.y + a.y * out - a.x * cu, z: c.z - cv }
  })
}

/** How far from the tower's top the drop's shaft and its foot run, past its two bends. */
const TOWER_FOOT = 120

/**
 * The track's share where it reaches the drop's floor (`INFERNO_TOWER`), the volcano's base at `baseY`: the first sample
 * at the tower's foot at or under the floor's height.
 */
export function dropFloorT(table: Pick<ArcTable, 't' | 'x' | 'y' | 'z' | 'count'>, baseY: number): number {
  return table.t[table.y.findIndex((y, i) => y <= baseY + INFERNO_TOWER.floorUp + 1 && Math.hypot(table.x[i] - INFERNO_TOWER.x, table.z[i] - INFERNO_TOWER.z) < TOWER_FOOT)]
}

/** The track's share where it first rides into the cone (the volcano's base at `baseY`): no shot reaches a seam through the rock before it. */
export function coneEntryT(table: Pick<ArcTable, 't' | 'x' | 'y' | 'z' | 'count'>, baseY: number): number {
  return coneCrossings(table, baseY).find((c) => c.inward)!.t
}

/** Whether the seams are targets at the track's share `t`: inside the cone (`entryT`) and before the drop's floor (`floorT`). */
export function seamsOpen(t: number, entryT: number, floorT: number): boolean {
  return t >= entryT && t < floorT
}

/**
 * Whether the plug blows, and by whom: the rider's third seam, else the car reaching the drop's floor (`floorT`, the
 * track's share there) on its own; null while it holds.
 */
export function plugBlow(seamsHit: number, t: number, floorT: number): 'rider' | 'timer' | null {
  if (seamsHit >= SEAM_COUNT) return 'rider'
  return t >= floorT ? 'timer' : null
}

/** The payload of `UNCORKED.event`: who blew it, and the hole the eruption comes out of (the Eruption wave's `releasedBy`, poured from `at`). */
export interface Uncorked extends WaveRelease {
  byRider: boolean
}

/** The blow-out's popup (`BonusScoredEvent.label`): here, in the volcano's chunk, not in `scoring.ts`' shared `UNCORKED`. */
export const UNCORKED_LABEL = 'Uncorked!'
