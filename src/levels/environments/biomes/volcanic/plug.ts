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
  // `u`: world up off the axis; `v`: the axis × u, across.
  const ux = -a.y * a.x
  const uy = 1 - a.y * a.y
  const uz = -a.y * a.z
  const ul = Math.hypot(ux, uy, uz)
  const u = { x: ux / ul, y: uy / ul, z: uz / ul }
  const v = { x: a.y * u.z - a.z * u.y, y: a.z * u.x - a.x * u.z, z: a.x * u.y - a.y * u.x }
  const out = PLUG.radius * PLUG.bulge * Math.cos(PLUG.seamPolar)
  const side = PLUG.radius * Math.sin(PLUG.seamPolar)
  return Array.from({ length: SEAM_COUNT }, (_, i) => {
    const az = Math.PI / 2 + (i * 2 * Math.PI) / SEAM_COUNT
    const cu = Math.sin(az) * side
    const cv = Math.cos(az) * side
    return { x: c.x + a.x * out + u.x * cu + v.x * cv, y: c.y + a.y * out + u.y * cu + v.y * cv, z: c.z + a.z * out + u.z * cu + v.z * cv }
  })
}

/** How far from the tower's top the drop's shaft and its foot run, past its two bends. */
const TOWER_FOOT = 120

/**
 * The track's share where it reaches the drop's floor (`INFERNO_TOWER`), the volcano's base at `baseY`: the first sample
 * at the tower's foot at or under the floor's height.
 */
export function dropFloorT(table: Pick<ArcTable, 't' | 'x' | 'y' | 'z' | 'count'>, baseY: number): number {
  for (let i = 0; i < table.count; i++) {
    const near = Math.hypot(table.x[i] - INFERNO_TOWER.x, table.z[i] - INFERNO_TOWER.z) < TOWER_FOOT
    if (near && table.y[i] <= baseY + INFERNO_TOWER.floorUp + 1) return table.t[i]
  }
  throw new Error('volcano plug: the track never reaches the drop tower\'s floor')
}

/** The track's share where it first rides into the cone (the volcano's base at `baseY`): no shot reaches a seam through the rock before it. */
export function coneEntryT(table: Pick<ArcTable, 't' | 'x' | 'y' | 'z' | 'count'>, baseY: number): number {
  const entry = coneCrossings(table, baseY).find((c) => c.inward)
  if (!entry) throw new Error('volcano plug: the track never rides into the cone')
  return entry.t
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
