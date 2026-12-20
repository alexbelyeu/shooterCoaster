import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose, type Paint } from '@/levels/environments/shared/paintedParts'
import { createRng } from '@/utils/rng'
import { TEMPLE, TEMPLE_PASSAGE } from './config'

// The stepped temple (#870), Jungle Ruins' hero landmark, in one geometry: seven weathered tiers mossed on every
// ledge, a stair up the front (+z) to a shrine with a dark doorway and a roof comb, vines hanging down the faces.
// Model space: the bottom tier's foot at y = 0, so it stands on the terrace's ground; the bottom tier runs on below it.

const STONE = ['#9c9478', '#8c876f', '#a59c80', '#7f7b66'] as const
const MOSS = '#56702f'
const MOSS_DARK = '#3e5524'
const VINE = '#2f4a1e'
const DOORWAY = '#16130f'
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

/** Weathered stone with moss on whatever faces up: picked per triangle by its centroid. */
function stoneMossed(top: number, seed: number): Paint {
  const rng = createRng(seed)
  const shades = Array.from({ length: 16 }, () => STONE[Math.floor(rng() * STONE.length)])
  return (x, y, z) => {
    if (y > top - 0.5) return Math.abs(Math.sin(x * 0.05) + Math.cos(z * 0.04)) > 0.4 ? MOSS : MOSS_DARK
    return shades[Math.floor(Math.abs(x * 0.013 + y * 0.03 + z * 0.011) * 7) % shades.length]
  }
}

function box(w: number, h: number, d: number, at: [number, number, number], paint: Paint, yaw = 0): THREE.BufferGeometry {
  return paintedAt(new THREE.BoxGeometry(w, h, d), paint, pose(at, [0, yaw, 0]))
}

export function buildTempleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const h = TEMPLE.tierHeight
  const topY = TEMPLE.tiers * h

  for (let i = 0; i < TEMPLE.tiers; i++) {
    const w = tierHalfWidth(i)
    const bottom = i === 0 ? -FOOTING : i * h
    const top = (i + 1) * h
    // Centred at the origin, the paint reads the box's own frame: its top face sits at half its height.
    if (i > 0) {
      parts.push(box(w * 2, top - bottom, w * 2, [0, (top + bottom) / 2, 0], stoneMossed((top - bottom) / 2, 40 + i)))
      continue
    }
    // The bottom tier round the passage: the blocks either side of it, its floor and its roof
    const { z, halfWidth, height } = TEMPLE_PASSAGE
    for (const [from, to] of [[-w, z - halfWidth], [z + halfWidth, w]]) {
      parts.push(box(w * 2, top - bottom, to - from, [0, (top + bottom) / 2, (from + to) / 2], stoneMossed((top - bottom) / 2, 40)))
    }
    parts.push(box(w * 2, -bottom, 2 * halfWidth, [0, bottom / 2, z], stoneMossed(-bottom / 2, 41)))
    parts.push(box(w * 2, top - height, 2 * halfWidth, [0, (top + height) / 2, z], stoneMossed((top - height) / 2, 42)))
  }

  // The stair: from the foot in front of the bottom tier to the top tier's edge, solid back into the temple.
  const steps = TEMPLE.tiers * STEPS_PER_TIER
  const zFoot = tierHalfWidth(0) + 150
  const zTop = tierHalfWidth(TEMPLE.tiers - 1)
  for (let k = 0; k < steps; k++) {
    const y = ((k + 1) / steps) * topY
    const front = zFoot - (k / steps) * (zFoot - zTop)
    const back = zTop - 20
    parts.push(box(STAIR_HALF_WIDTH * 2, y + 10, front - back, [0, (y - 10) / 2, (front + back) / 2], k % 2 ? STONE[0] : STONE[1]))
  }
  // Balustrades: a sloped slab each side of the stair
  const slope = Math.atan2(topY, zFoot - zTop)
  const run = Math.hypot(topY, zFoot - zTop)
  for (const side of [-1, 1]) {
    parts.push(paintedAt(new THREE.BoxGeometry(16, 22, run), STONE[3],
      pose([side * (STAIR_HALF_WIDTH + 8), topY / 2 + 8, (zFoot + zTop) / 2], [slope, 0, 0])))
  }

  // The shrine on top: walls, a dark doorway facing the stair, a stepped roof and its comb
  const shrineW = tierHalfWidth(TEMPLE.tiers - 1) * 0.75
  parts.push(box(shrineW * 2, 70, shrineW * 1.6, [0, topY + 35, 0], stoneMossed(35, 90)))
  parts.push(box(40, 52, 6, [0, topY + 26, shrineW * 0.8 + 1], DOORWAY))
  parts.push(box(shrineW * 2.2, 10, shrineW * 1.8, [0, topY + 75, 0], MOSS_DARK))
  parts.push(painted(new THREE.CylinderGeometry(shrineW * 0.25, shrineW * 1.1, 24, 4, 1).rotateY(Math.PI / 4), STONE[2], [0, topY + 92, 0]))
  parts.push(box(shrineW * 1.1, 32, 10, [0, topY + 118, 0], STONE[1]))

  // Vines down the faces and fallen blocks on the ledges, seeded
  const rng = createRng(870)
  for (let n = 0; n < 46; n++) {
    const tier = Math.floor(rng() * TEMPLE.tiers)
    const w = tierHalfWidth(tier)
    const top = (tier + 1) * h
    const length = h * (0.5 + rng() * 1.6)
    const along = (rng() * 2 - 1) * (w - 12)
    const face = Math.floor(rng() * 4)
    if (face === 0 && Math.abs(along) < STAIR_HALF_WIDTH + 20) continue
    // Not over the passage's doors on the east and west faces (centred on the faces: `TEMPLE_PASSAGE.z` is 0)
    if (tier === 0 && face % 2 === 1 && Math.abs(along) < TEMPLE_PASSAGE.halfWidth + 12) continue
    const yaw = (face * Math.PI) / 2
    const [sx, sz] = [Math.sin(yaw), Math.cos(yaw)]
    // A face's outward normal is (sx, sz); `along` runs across it.
    const at: [number, number, number] = [sx * (w + 2) + sz * along, top - length / 2, sz * (w + 2) - sx * along]
    parts.push(box(6 + rng() * 6, length, 3, at, rng() < 0.5 ? VINE : MOSS_DARK, yaw))
  }
  for (let n = 0; n < 14; n++) {
    const tier = 1 + Math.floor(rng() * (TEMPLE.tiers - 2))
    const w = tierHalfWidth(tier)
    const a = rng() * Math.PI * 2
    const r = w - 20 - rng() * 10
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (Math.abs(x) < STAIR_CLEAR && z > 0) continue
    const s = 14 + rng() * 14
    parts.push(paintedAt(new THREE.BoxGeometry(s * 1.4, s, s), STONE[Math.floor(rng() * STONE.length)],
      pose([x, (tier + 1) * h + s * 0.4, z], [rng() * 0.4, rng() * Math.PI, rng() * 0.3])))
  }
  return mergePainted(parts)
}

/** A torch's flame stands this far over the ledge it burns on. */
const TORCH_FLAME = 14

/** The glyphs carved round every tier's faces (#1418), a row at mid-tier: their width, height and spacing along a face. */
export const TEMPLE_GLYPH = { width: 30, height: 12, spacing: 84 } as const

/**
 * Where the glyphs stand, model frame: each one's middle, a unit off its face, and its face's yaw (its outward normal is
 * (sin, cos) of it). None on the stair or over the passage's doors.
 */
export function templeGlyphs(): { at: [number, number, number]; yaw: number }[] {
  const out: { at: [number, number, number]; yaw: number }[] = []
  for (let tier = 0; tier < TEMPLE.tiers; tier++) {
    const w = tierHalfWidth(tier)
    const y = (tier + 0.5) * TEMPLE.tierHeight
    const run = Math.floor((2 * (w - TEMPLE_GLYPH.width)) / TEMPLE_GLYPH.spacing)
    for (let face = 0; face < 4; face++) {
      const yaw = (face * Math.PI) / 2
      const sx = Math.sin(yaw)
      const sz = Math.cos(yaw)
      for (let k = 0; k <= run; k++) {
        const along = (k - run / 2) * TEMPLE_GLYPH.spacing
        if (face === 0 && Math.abs(along) < STAIR_CLEAR + TEMPLE_GLYPH.width) continue
        if (tier === 0 && face % 2 === 1 && Math.abs(along) < TEMPLE_PASSAGE.halfWidth + TEMPLE_GLYPH.width) continue
        out.push({ at: [sx * (w + 1) + sz * along, y, sz * (w + 1) - sx * along], yaw })
      }
    }
  }
  return out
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

/** The passage's torches (#1238) down both walls, `inset` off them (past their glow's radius, or the wall cuts its sprite square). */
export const PASSAGE_TORCH = { spacing: 110, height: 30, inset: 10 } as const

/** Where the passage's torches burn, model frame: a pair across the passage every `spacing`, door to door. */
export function passageTorches(): [number, number, number][] {
  const { z, halfWidth } = TEMPLE_PASSAGE
  const run = Math.floor((2 * TEMPLE.base - PASSAGE_TORCH.spacing) / PASSAGE_TORCH.spacing)
  const out: [number, number, number][] = []
  for (let k = 0; k <= run; k++) {
    for (const side of [-1, 1]) out.push([(k - run / 2) * PASSAGE_TORCH.spacing, PASSAGE_TORCH.height, z + side * (halfWidth - PASSAGE_TORCH.inset)])
  }
  return out
}

/** How far a torch's light reaches: at this distance it has fallen to half. */
const TORCH_REACH = 26

/** The torches' light on a point (#2124): each falls off as 1 / (1 + (d / `TORCH_REACH`)⁴), summed, a pool with a soft edge. */
export function torchLight(x: number, y: number, z: number, torches: readonly (readonly number[])[]): number {
  let light = 0
  for (const [tx, ty, tz] of torches) light += 1 / (1 + (((x - tx) ** 2 + (y - ty) ** 2 + (z - tz) ** 2) / TORCH_REACH ** 2) ** 2)
  return light
}

/** The stone in the dark (no torch near), the torchlight's strength and warmth on it, half the mortar's width, and how far the masonry stands off the temple's stone. */
const LINER_DARK = 0.03
const LINER_GAIN = 0.9
const LINER_WARM = [1, 0.68, 0.38]
const MORTAR = 0.4
const LINER_STANDOFF = 1

/**
 * The passage's masonry (#2124), model frame: ashlar courses down both walls and flagstones on the floor, every other row
 * offset by half a block, each block its own quad a mortar's width short of its neighbours (the temple's dark face behind
 * reads as the mortar). Its colours bake the torches' light in (`torchLight`), so it draws unlit: the stone glows warm round
 * each torch and falls dark between them, and the floor's pools of light show the rider the way through.
 */
export function passageLinerGeometry(): THREE.BufferGeometry {
  const { z, halfWidth, height } = TEMPLE_PASSAGE
  const w = tierHalfWidth(0)
  const torches = passageTorches()
  const rng = createRng(2124)
  const stone = new THREE.Color()
  const position: number[] = []
  const color: number[] = []
  const across = halfWidth - LINER_STANDOFF
  // Each surface: its rows' count and span, a block's length, and the point a block's (along, across its row) corner is at.
  const surfaces: [number, number, number, number, (a: number, b: number) => number[]][] = [
    [6, 0, height, 20, (a, b) => [a, b, z - across]],
    [6, 0, height, 20, (a, b) => [a, b, z + across]],
    [4, z - across, z + across, 26, (a, b) => [a, LINER_STANDOFF, b]],
  ]
  for (const [rows, from, to, length, at] of surfaces) {
    const row = (to - from) / rows
    for (let r = 0; r < rows; r++) {
      for (let x = -w - ((r % 2) * length) / 2; x < w; x += length) {
        const shade = stone.set(STONE[Math.floor(rng() * STONE.length)]).multiplyScalar(0.75 + rng() * 0.4).toArray()
        const [a0, a1, b0, b1] = [Math.max(x, -w) + MORTAR, Math.min(x + length, w) - MORTAR, from + r * row + MORTAR, from + (r + 1) * row - MORTAR]
        for (const [a, b] of [[a0, b0], [a1, b0], [a1, b1], [a0, b0], [a1, b1], [a0, b1]]) {
          const p = at(a, b)
          const light = LINER_GAIN * torchLight(p[0], p[1], p[2], torches)
          position.push(...p)
          color.push(...LINER_WARM.map((warm, c) => shade[c] * (LINER_DARK + light * warm)))
        }
      }
    }
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
}
