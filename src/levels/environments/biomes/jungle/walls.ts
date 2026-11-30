/**
 * The temple's stepped faces as `WallSurface`s (#1195, pure), where level 8's temple spiders swarm. A surface is flat, so
 * each band of tiers gets the sloped plane through its steps' mid-lines: the stone comes through it at the top of each
 * step by half a tier's inset, and the spider's standoff (`CRAWL.standoff`) keeps it out of that. Two bands a face, the
 * bottom tiers and the narrower ones over them; the front's bottom band either side of the stair (the top band is too
 * narrow beside it). The shrine's tier stays bare.
 */
import type { TrackParams, WallSurface } from '@/types/level'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { TEMPLE } from './config'
import { JUNGLE_TRACK } from './jungleTrack'
import { STAIR_CLEAR, tierHalfWidth } from './templeGeometry'

type XZ = { x: number; z: number }

/** Tiers per band, from the bottom: `[first, last]`. */
const BANDS = [[0, 2], [3, 5]] as const
/** Kept in from each band's narrowest tier's corners. */
const CORNER = 12

/** The temple's model frame turned to the world's (`Features.tsx`: `rotateY(TEMPLE.yaw)`). */
function toWorld(p: XZ): XZ {
  const c = Math.cos(TEMPLE.yaw)
  const s = Math.sin(TEMPLE.yaw)
  return { x: p.x * c + p.z * s, z: -p.x * s + p.z * c }
}

/**
 * The plane over tiers `first..last` of the face whose outward normal is `out` (model frame), from `from` to `to` across it
 * along `along` (`along` × up = `out`, so the wall's `right × up` faces out of the stone).
 */
function band(id: string, out: XZ, along: XZ, [first, last]: readonly [number, number], from: number, to: number): WallSurface {
  const h = TEMPLE.tierHeight
  const inset = tierHalfWidth(first) - tierHalfWidth(first + 1)
  const bottom = { d: tierHalfWidth(first) + inset / 2, y: first * h }
  const top = { d: tierHalfWidth(last) - inset / 2, y: (last + 1) * h }
  const slant = Math.hypot(top.y - bottom.y, bottom.d - top.d)
  const inward = (bottom.d - top.d) / slant
  const foot = toWorld({ x: out.x * bottom.d + along.x * from, z: out.z * bottom.d + along.z * from })
  const right = toWorld(along)
  const back = toWorld(out)
  return {
    id,
    origin: { x: TEMPLE.x + foot.x, y: TEMPLE.ground + bottom.y, z: TEMPLE.z + foot.z },
    right: { x: right.x, y: 0, z: right.z },
    up: { x: -back.x * inward, y: (top.y - bottom.y) / slant, z: -back.z * inward },
    width: to - from,
    height: slant,
  }
}

/** The four faces, model frame: the stair's (+z) first. */
const FACES: readonly { name: string; out: XZ; along: XZ }[] = [
  { name: 'front', out: { x: 0, z: 1 }, along: { x: 1, z: 0 } },
  { name: 'east', out: { x: 1, z: 0 }, along: { x: 0, z: -1 } },
  { name: 'back', out: { x: 0, z: -1 }, along: { x: -1, z: 0 } },
  { name: 'west', out: { x: -1, z: 0 }, along: { x: 0, z: 1 } },
]

const TEMPLE_WALLS: readonly WallSurface[] = FACES.flatMap(({ name, out, along }) =>
  BANDS.flatMap((tiers, b) => {
    const half = tierHalfWidth(tiers[1]) - CORNER
    const id = `${name}-${b === 0 ? 'low' : 'high'}`
    if (name !== 'front') return [band(id, out, along, tiers, -half, half)]
    if (half - STAIR_CLEAR < 2 * CORNER * 4) return []
    return [band(`${id}-l`, out, along, tiers, -half, -STAIR_CLEAR), band(`${id}-r`, out, along, tiers, STAIR_CLEAR, half)]
  }),
)

/**
 * Standing ruin walls beside the valley run (`Decorations.tsx` builds them): the temple's faces are behind the valley's
 * hills from most of the ride, so a spider swarm needs a wall the rider can see. Each stands `off` beside the ride at arc
 * fraction `t` (`side` 1 its left), facing it, its foot just under the lowest ground along it.
 */
export const RUINS = [
  { t: 0.3, side: -1, off: 240 },
  { t: 0.34, side: 1, off: 280 },
  { t: 0.45, side: 1, off: 240 },
  { t: 0.48, side: 1, off: 280 },
] as const
export const RUIN_SIZE = { width: 340, height: 170, sink: 12 } as const

function ruinWalls(): WallSurface[] {
  const curve = createTrackCurve(JUNGLE_TRACK as TrackParams)
  const ground = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
  const { width, height, sink } = RUIN_SIZE
  return RUINS.map(({ t, side, off }, i) => {
    const p = curve.getPointAt(t)
    const d = curve.getTangentAt(t)
    const h = Math.hypot(d.x, d.z)
    // Out of the face, back to the ride; `right × up` is that with `up` straight up.
    const face = { x: (-d.z / h) * side, z: (d.x / h) * side }
    const right = { x: face.z, y: 0, z: -face.x }
    const cx = p.x - face.x * off
    const cz = p.z - face.z * off
    let foot = Infinity
    for (let k = 0; k <= 8; k++) {
      const u = (k / 8 - 0.5) * width
      foot = Math.min(foot, ground(cx + right.x * u, cz + right.z * u))
    }
    return {
      id: `ruin-${i}`,
      origin: { x: cx - (right.x * width) / 2, y: foot - sink, z: cz - (right.z * width) / 2 },
      right,
      up: { x: 0, y: 1, z: 0 },
      width,
      height,
    }
  })
}

export const JUNGLE_WALLS: readonly WallSurface[] = [...TEMPLE_WALLS, ...ruinWalls()]
