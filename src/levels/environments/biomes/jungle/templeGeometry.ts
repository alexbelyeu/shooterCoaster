import * as THREE from 'three'
import { geometryOf, mergePainted, painted } from '@/levels/environments/shared/paintedParts'
import { createRng } from '@/utils/rng'
import { block, carving, CUT, eyePair, slab, TOOTH } from './cloisterGeometry'
import { TEMPLE, TEMPLE_PASSAGE } from './config'
import { STONE } from './jungleProps'

// The stepped temple (#870), Jungle Ruins' hero landmark, in one geometry: seven tiers mossed on every ledge under a
// cornice, a stair up the front (+z) to a shrine with a dark doorway and a roof comb, and the Guardian's head round the door
// the ride goes in by, its mouth (#3202). The stone's blocks, moss and roots are its material's (`templeStone.ts`).
// Model space: the bottom tier's foot at y = 0, so it stands on the terrace's ground; the bottom tier runs on below it.

/** How far the bottom tier runs on into the ground, so the terrace's falloff never shows its underside. */
const FOOTING = 120
const STAIR_HALF_WIDTH = 55
const STEPS_PER_TIER = 4
/** Half the stair's width with its balustrades and a margin: the front face's walls (`walls.ts`) start past it. */
export const STAIR_CLEAR = STAIR_HALF_WIDTH + 30

/** Half the width of tier `i` (0 = bottom). */
export function tierHalfWidth(i: number): number {
  return TEMPLE.base * (1 - i * 0.115)
}

/**
 * The Guardian's head on the west face, round the door the ride goes in by: half its width, how far it stands out, and its top at
 * the third ledge. It keeps inside the gap the spiders' walls leave (`walls.ts`).
 */
const GATE = { half: 72, depth: 16, top: 146 } as const
/** His face's width, its teeth then as wide as the door and hanging into it, and its middle's height. */
const FACE = 140
const FACE_Y = 81

export function buildTempleGeometry(): THREE.BufferGeometry {
  const h = TEMPLE.tierHeight
  const topY = TEMPLE.tiers * h
  const w = tierHalfWidth(0)
  const door = TEMPLE_PASSAGE.halfWidth
  const height = TEMPLE_PASSAGE.height
  const front = -w - GATE.depth
  const back = -tierHalfWidth(2)
  const parts = [
    // The bottom tier's floor and roof over the passage, and his brow; his eyes and his face
    block(0, 0, -FOOTING, 0, w * 2, 2 * door),
    block(0, 0, height, h, w * 2, 2 * door),
    block((front + back) / 2, 0, height, GATE.top, back - front, 2 * GATE.half),
    ...[...carving(false), ...eyePair()].map((g) => g.scale(FACE, FACE, FACE).rotateY(-Math.PI / 2).translate(front, FACE_Y, 0)),
  ]
  // The bottom tier either side of the passage, and the jambs of his door
  for (const side of [-1, 1]) {
    parts.push(block(0, (side * (w + door)) / 2, -FOOTING, h, w * 2, w - door))
    parts.push(block(front + GATE.depth / 2, (side * (GATE.half + door)) / 2, -FOOTING, height, GATE.depth, GATE.half - door))
  }
  for (let i = 0; i < TEMPLE.tiers; i++) {
    const width = 2 * tierHalfWidth(i)
    const top = (i + 1) * h
    if (i) parts.push(block(0, 0, i * h, top, width, width))
    parts.push(slab(TOOTH, 0, 0, top - 9, top - 1, width + 8, width + 8))
  }
  // Each glyph's panel: a pale edge, and the dark it is cut into
  for (const [out, grow, color] of [[2, 14, TOOTH], [4, 8, CUT]] as const) {
    for (const { at, yaw } of templeGlyphs(out)) parts.push(painted(new THREE.PlaneGeometry(TEMPLE_GLYPH.width + grow, TEMPLE_GLYPH.height + grow), color, at, [0, yaw, 0]))
  }

  // The stair: from the foot in front of the bottom tier to the top tier's edge, solid back into the temple.
  const steps = TEMPLE.tiers * STEPS_PER_TIER
  const zFoot = w + 150
  const zTop = tierHalfWidth(TEMPLE.tiers - 1)
  const depth = zFoot - zTop
  for (let k = 0; k < steps; k++) {
    const run = depth * (1 - k / steps) + 20
    parts.push(slab(STONE, 0, zTop - 20 + run / 2, -10, ((k + 1) / steps) * topY, STAIR_HALF_WIDTH * 2, run))
  }
  // Balustrades: a sloped slab each side of the stair
  for (const side of [-1, 1]) {
    parts.push(painted(new THREE.BoxGeometry(16, 22, Math.hypot(topY, depth)), TOOTH,
      [side * (STAIR_HALF_WIDTH + 8), topY / 2 + 8, (zFoot + zTop) / 2], [Math.atan2(topY, depth), 0, 0]))
  }

  // The shrine on top: walls, a dark doorway facing the stair, a roof and its comb
  const shrineW = zTop * 0.75
  parts.push(
    block(0, 0, topY, topY + 70, shrineW * 2, shrineW * 1.6),
    slab(CUT, 0, shrineW * 0.8 + 1, topY, topY + 52, 40, 6),
    block(0, 0, topY + 70, topY + 80, shrineW * 2.2, shrineW * 1.8),
    block(0, 0, topY + 80, topY + 134, shrineW * 1.1, 10),
  )
  return mergePainted(parts)
}

/** A torch's flame stands this far over the ledge it burns on. */
const TORCH_FLAME = 14

/** The glyphs carved round every tier's faces (#1418), a row at mid-tier: their width, height and spacing along a face. */
export const TEMPLE_GLYPH = { width: 30, height: 12, spacing: 84 } as const

/**
 * Where the glyphs stand, model frame: each one's middle, `out` off its face, and its face's yaw (its outward normal is
 * (sin, cos) of it). None on the stair, or over either of the passage's doors as high as the Guardian's head.
 */
export function templeGlyphs(out: number): { at: [number, number, number]; yaw: number }[] {
  const glyphs: { at: [number, number, number]; yaw: number }[] = []
  for (let tier = 0; tier < TEMPLE.tiers; tier++) {
    const w = tierHalfWidth(tier)
    const y = (tier + 0.5) * TEMPLE.tierHeight
    const run = Math.floor((2 * (w - TEMPLE_GLYPH.width)) / TEMPLE_GLYPH.spacing)
    for (let face = 0; face < 4; face++) {
      const yaw = (face * Math.PI) / 2
      const sx = Math.sin(yaw)
      const sz = Math.cos(yaw)
      const clear = face === 0 ? STAIR_CLEAR : face % 2 && y < GATE.top ? GATE.half : -TEMPLE_GLYPH.width
      for (let k = 0; k <= run; k++) {
        const along = (k - run / 2) * TEMPLE_GLYPH.spacing
        if (Math.abs(along) < clear + TEMPLE_GLYPH.width) continue
        glyphs.push({ at: [sx * (w + out) + sz * along, y, sz * (w + out) - sx * along], yaw })
      }
    }
  }
  return glyphs
}

/**
 * The Night Ride's torches on the temple (#1296), in its model frame: one on each corner of every ledge, a pair either side
 * of the stair's balustrades on each, and two by the shrine's doorway, so the stepped silhouette reads in the dark from
 * any side.
 */
export function templeTorches(): [number, number, number][] {
  const h = TEMPLE.tierHeight
  const torches: [number, number, number][] = []
  for (let i = 0; i < TEMPLE.tiers - 1; i++) {
    const ledge = (tierHalfWidth(i) + tierHalfWidth(i + 1)) / 2
    const y = (i + 1) * h + TORCH_FLAME
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) torches.push([sx * ledge, y, sz * ledge])
      torches.push([sx * (STAIR_CLEAR - 5), y, ledge])
    }
  }
  const shrineFront = tierHalfWidth(TEMPLE.tiers - 1) * 0.75 * 0.8
  for (const sx of [-1, 1]) torches.push([sx * 34, TEMPLE.tiers * h + 30, shrineFront + 8])
  return torches
}

/** The torches' light on a point (#2124): each falls off as 1 / (1 + (d / 26)⁴), summed, a pool with a soft edge (half at 26 units). */
export function torchLight(x: number, y: number, z: number, torches: readonly number[]): number {
  let light = 0
  for (let i = 0; i < torches.length; i += 3) light += 1 / (1 + (((x - torches[i]) ** 2 + (y - torches[i + 1]) ** 2 + (z - torches[i + 2]) ** 2) / 676) ** 2)
  return light
}

/**
 * The passage's stone in torchlight at full strength (the temple's tan, warmed), in the dark with no torch near, and the floor's
 * even light: pools of torchlight on it streamed under the car as a strobe (the review's flicker, #2151).
 */
const LINER_LIT = [0.27, 0.16, 0.06]
const LINER_DARK = 0.03
const LINER_FLOOR = 0.35

/**
 * A surface of the passage: its rows' count and span, a block's length, the point at a block's (along, across its row)
 * corner, and whether the torches light it (the floor has its own even light).
 */
type Surface = [number, number, number, number, (a: number, b: number) => number[], boolean?]

/**
 * The passage's masonry (#2124), model frame: ashlar courses down both walls and flagstones on the floor, every other row
 * offset by half a block, each block its own quad 0.8 short of its neighbours (the temple's dark face behind, 1 unit back,
 * reads as the mortar). Its colours bake the torches' light in (`torchLight`), so it draws unlit: the stone glows warm round
 * each torch and falls dark between them, and the floor's pools of light show the rider the way through.
 */
export function passageLinerGeometry(torches: readonly number[]): THREE.BufferGeometry {
  const w = tierHalfWidth(0)
  const rng = createRng(2124)
  const position: number[] = []
  const color: number[] = []
  const across = TEMPLE_PASSAGE.halfWidth - 1
  const surfaces: Surface[] = [
    ...[-across, across].map((z): Surface => [6, 0, TEMPLE_PASSAGE.height, 20, (a, b) => [a, b, z], true]),
    [4, -across, across, 26, (a, b) => [a, 1, b]],
  ]
  for (const [rows, from, to, length, at, lit] of surfaces) {
    const row = (to - from) / rows
    for (let r = 0; r < rows; r++) {
      for (let x = -w - ((r % 2) * length) / 2; x < w; x += length) {
        const shade = 0.75 + rng() * 0.4
        const [a0, a1, b0, b1] = [Math.max(x, -w) + 0.4, Math.min(x + length, w) - 0.4, from + r * row + 0.4, from + (r + 1) * row - 0.4]
        for (const [a, b] of [[a0, b0], [a1, b0], [a1, b1], [a0, b0], [a1, b1], [a0, b1]]) {
          const p = at(a, b)
          const light = shade * (LINER_DARK + (lit ? torchLight(p[0], p[1], p[2], torches) : LINER_FLOOR))
          position.push(...p)
          color.push(...LINER_LIT.map((c) => c * light))
        }
      }
    }
  }
  return geometryOf({ position, color })
}
