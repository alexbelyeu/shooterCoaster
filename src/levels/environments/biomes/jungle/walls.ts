/**
 * Level 8's spider walls (#1195): each band of the temple's tiers as the sloped plane through its steps' mid-lines (the
 * spider's `CRAWL.standoff` clears the steps poking through), the dark passage's side walls inside it (#1238), plus standing
 * ruins beside the valley run.
 */
import type { TrackParams, WallSurface } from '@/types/level'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { CRAWL } from '@/entities/enemies/templeSpiderMotion'
import { TEMPLE, TEMPLE_PASSAGE } from './config'
import { JUNGLE_TRACK } from './jungleTrack'
import { STAIR_CLEAR, tierHalfWidth } from './templeGeometry'

type XZ = { x: number; z: number }

/** Tiers per band, from the bottom: `[first, last]`. */
const BANDS = [[0, 2], [3, 5]] as const
/** Half the gap the bottom band leaves round the passage's doors (`TEMPLE_PASSAGE`), so no spider crawls over one. */
const DOOR_CLEAR = TEMPLE_PASSAGE.halfWidth + 30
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
    if (name === 'east' || name === 'west') {
      if (b > 0) return [band(id, out, along, tiers, -half, half)]
      // Round the passage's door in the bottom tier (`along` runs to -z on the east face, +z on the west)
      const door = name === 'east' ? -TEMPLE_PASSAGE.z : TEMPLE_PASSAGE.z
      return [band(`${id}-l`, out, along, tiers, -half, door - DOOR_CLEAR), band(`${id}-r`, out, along, tiers, door + DOOR_CLEAR, half)]
    }
    if (name !== 'front') return [band(id, out, along, tiers, -half, half)]
    if (half - STAIR_CLEAR < 2 * CORNER * 4) return []
    return [band(`${id}-l`, out, along, tiers, -half, -STAIR_CLEAR), band(`${id}-r`, out, along, tiers, STAIR_CLEAR, half)]
  }),
)

/**
 * The passage's two side walls (#1238), facing in across the rails: each plane `CRAWL.standoff` less a belly's gap behind its
 * stone face, so a spider clings just off the face, from the floor to the roof and door to door.
 */
const PASSAGE_WALLS: readonly WallSurface[] = [1, -1].map((side) => {
  const { z, halfWidth, height } = TEMPLE_PASSAGE
  const half = tierHalfWidth(0)
  const plane = halfWidth + CRAWL.standoff - 3
  // The face's normal is (0, -side) in the model frame; `right × up` is that with `up` straight up.
  const origin = toWorld({ x: side * half, z: z + side * plane })
  const right = toWorld({ x: -side, z: 0 })
  return {
    id: `passage-${side > 0 ? 'l' : 'r'}`,
    origin: { x: TEMPLE.x + origin.x, y: TEMPLE.ground, z: TEMPLE.z + origin.z },
    right: { x: right.x, y: 0, z: right.z },
    up: { x: 0, y: 1, z: 0 },
    width: 2 * half,
    height,
    dark: true,
  }
})

/** Ruins `off` beside the ride at arc fraction `t` (`side` 1 its left), facing it, clear of the temple (`onTemple`, #1247): the valley's hills hide the temple's faces from most of the ride. */
export const RUINS = [
  { t: 0.25, side: -1, off: 240 },
  { t: 0.33, side: -1, off: 280 },
  { t: 0.52, side: -1, off: 240 },
  { t: 0.5, side: 1, off: 280 },
] as const
export const RUIN_SIZE = { width: 340, height: 170, sink: 12 } as const

/**
 * Each ruin's origin is `sink` under the highest ground on its face and out to a spider's `CRAWL.standoff` in front of it,
 * so a spider kept `CRAWL.margin` up the face is never in the hillside (#1212); `Decorations.tsx` buries the masonry down
 * to the lowest ground under it.
 */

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
    let foot = -Infinity
    for (let k = 0; k <= 32; k++) {
      const u = (k / 32 - 0.5) * width
      for (const out of [0, CRAWL.standoff / 2, CRAWL.standoff]) {
        foot = Math.max(foot, ground(cx + right.x * u + face.x * out, cz + right.z * u + face.z * out))
      }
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

export const JUNGLE_WALLS: readonly WallSurface[] = [...TEMPLE_WALLS, ...PASSAGE_WALLS, ...ruinWalls()]
