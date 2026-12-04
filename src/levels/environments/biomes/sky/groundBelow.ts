// The world under the cloud sea (#1400), pure: what shows through the hole once the clouds part, two kilometres down.
// A patchwork of fields with hedges between them, woods, a river winding to a coastline, and a toy town at its mouth,
// painted once into an RGBA texture (`GroundBelow.tsx` puts it on one plane, hazed by the scene's fog).

import { PARTING } from './cloudParting'

export const GROUND = {
  /** How far under the cloud sea's top it lies. */
  drop: 2000,
  /** The plane's side (world units), centred under the hole: past it the haze has the ground. */
  size: 18000,
  /** Texels a side. */
  texels: 1024,
} as const

/** The coast's heading out to sea (south-east, under the fight) and how far out from the hole's centre it runs. */
const COAST = { dx: 0.74, dz: 0.67, at: 3800, warp: 700, beach: 90 } as const
/** The river: from far inland in the north-west, meandering out past the coast (drawn only inland, so it meets it wherever it runs). */
const RIVER = { from: [-7000, -7500], to: [2700, 3700], meander: 520, width: 26, mouthWidth: 70 } as const
/** The town on the river's mouth: roofs scattered round its square. */
const TOWN = { x: 1650, z: 2750, radius: 520, roofs: 70 } as const
/** The fields' grid: turned off the axes, cells this long and wide, a hedge this thick between them. */
const FIELDS = { turn: 0.35, long: 420, wide: 260, hedge: 16 } as const

type Rgb = readonly [number, number, number]
const CROPS: readonly Rgb[] = [
  [122, 150, 74], [146, 168, 86], [98, 132, 66], [196, 178, 104], [178, 160, 88], [150, 120, 78], [132, 156, 96], [210, 194, 128],
]
const HEDGE: Rgb = [70, 96, 52]
const WOOD: Rgb = [58, 86, 52]
const SAND: Rgb = [222, 206, 160]
const SHALLOW: Rgb = [96, 156, 168]
const SEA: Rgb = [52, 98, 138]
const WATER: Rgb = [84, 128, 150]
const ROOFS: readonly Rgb[] = [[186, 84, 62], [206, 112, 78], [236, 228, 212], [160, 70, 58]]

function hash(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function noise(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy)
  const b = hash(ix + 1, iy)
  const c = hash(ix, iy + 1)
  const d = hash(ix + 1, iy + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

const fbm = (x: number, y: number) => 0.55 * noise(x, y) + 0.3 * noise(x * 2.1 + 7, y * 2.1 + 3) + 0.15 * noise(x * 4.3 + 1, y * 4.3 + 9)

/** World x, z (relative to the hole's centre) of texel (i, j): the plane lies under the hole, its v running north. */
export function texelWorld(i: number, j: number): [number, number] {
  const n = GROUND.texels
  return [((i + 0.5) / n - 0.5) * GROUND.size, -((j + 0.5) / n - 0.5) * GROUND.size]
}

/** How far out to sea (world units past the coastline, negative inland) a point lies, relative to the hole's centre. */
export function seaward(x: number, z: number): number {
  return x * COAST.dx + z * COAST.dz - COAST.at - (fbm(x / 1400, z / 1400) - 0.5) * 2 * COAST.warp
}

/** Stamps a disc of `rgb` at world (x, z) relative to the centre into the texture. */
function stamp(px: Uint8Array, x: number, z: number, radius: number, rgb: Rgb) {
  const n = GROUND.texels
  const per = GROUND.size / n
  const ci = (x / GROUND.size + 0.5) * n - 0.5
  const cj = (-z / GROUND.size + 0.5) * n - 0.5
  const r = Math.max(0.5, radius / per)
  for (let j = Math.floor(cj - r); j <= Math.ceil(cj + r); j++) {
    for (let i = Math.floor(ci - r); i <= Math.ceil(ci + r); i++) {
      if (i < 0 || j < 0 || i >= n || j >= n || (i - ci) ** 2 + (j - cj) ** 2 > r * r) continue
      const o = (j * n + i) * 4
      px[o] = rgb[0]
      px[o + 1] = rgb[1]
      px[o + 2] = rgb[2]
    }
  }
}

/** Points along the river from its source to its mouth, every `step` world units or so, with the river's width there. */
export function riverCourse(step = 12): { x: number; z: number; width: number }[] {
  const [x0, z0] = RIVER.from
  const [x1, z1] = RIVER.to
  const length = Math.hypot(x1 - x0, z1 - z0)
  const nx = -(z1 - z0) / length
  const nz = (x1 - x0) / length
  const steps = Math.ceil(length / step)
  return Array.from({ length: steps + 1 }, (_, k) => {
    const s = k / steps
    // Tapers to nothing at the mouth so it meets the coast where it was aimed
    const off = RIVER.meander * Math.sin(s * Math.PI) * (Math.sin(s * 17) * 0.7 + Math.sin(s * 41 + 1.3) * 0.3)
    return { x: x0 + (x1 - x0) * s + nx * off, z: z0 + (z1 - z0) * s + nz * off, width: RIVER.width + (RIVER.mouthWidth - RIVER.width) * s ** 4 }
  })
}

/** The town's roofs (relative to the hole's centre): seeded round its square, none in the river. */
export function townRoofs(): { x: number; z: number; size: number; rgb: Rgb }[] {
  return Array.from({ length: TOWN.roofs }, (_, k) => {
    const a = hash(k, 11) * Math.PI * 2
    const d = TOWN.radius * Math.sqrt(hash(k, 23))
    return { x: TOWN.x + Math.cos(a) * d, z: TOWN.z + Math.sin(a) * d, size: 14 + hash(k, 37) * 14, rgb: ROOFS[Math.floor(hash(k, 41) * ROOFS.length)] }
  }).filter((r) => seaward(r.x, r.z) < -COAST.beach)
}

/** The ground's texture, RGBA sRGB, `GROUND.texels` square, row 0 the plane's south edge. */
export function paintGroundBelow(): Uint8Array {
  const n = GROUND.texels
  const px = new Uint8Array(n * n * 4)
  const cos = Math.cos(FIELDS.turn)
  const sin = Math.sin(FIELDS.turn)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [x, z] = texelWorld(i, j)
      const sea = seaward(x, z)
      let rgb: Rgb
      if (sea > 0) {
        rgb = sea < 260 ? SHALLOW : SEA
      } else if (sea > -COAST.beach) {
        rgb = SAND
      } else {
        const u = (x * cos + z * sin) / FIELDS.long
        const v = (-x * sin + z * cos) / FIELDS.wide
        const cu = Math.floor(u)
        // Every other row of fields slides along, so the hedges don't line up into a grid
        const cv = Math.floor(v + (hash(cu, 3) > 0.5 ? 0.5 : 0))
        const edge = Math.min(u - cu, 1 - (u - cu)) * FIELDS.long
        const edgeV = Math.min(v - Math.floor(v), 1 - (v - Math.floor(v))) * FIELDS.wide
        if (fbm(x / 1800 + 40, z / 1800) > 0.62) rgb = WOOD
        else if (Math.min(edge, edgeV) < FIELDS.hedge) rgb = HEDGE
        else rgb = CROPS[Math.floor(hash(cu, cv) * CROPS.length)]
      }
      // A little mottle on every texel, so no field is flat paint
      const m = 0.92 + 0.16 * noise(x / 60, z / 60)
      const o = (j * n + i) * 4
      px[o] = Math.min(255, rgb[0] * m)
      px[o + 1] = Math.min(255, rgb[1] * m)
      px[o + 2] = Math.min(255, rgb[2] * m)
      px[o + 3] = 255
    }
  }
  for (const p of riverCourse()) if (seaward(p.x, p.z) < 0) stamp(px, p.x, p.z, p.width, WATER)
  for (const r of townRoofs()) stamp(px, r.x, r.z, r.size, r.rgb)
  return px
}

/** The plane's centre in world space: under the hole. */
export const GROUND_SITE = { x: PARTING.x, z: PARTING.z } as const
