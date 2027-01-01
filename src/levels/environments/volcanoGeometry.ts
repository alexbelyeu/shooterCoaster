import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ArcTable } from '@/track/arcLength'

/** Volcano shape in its local frame (base centre at the origin). */
export const VOLCANO = {
  baseRadius: 1200,
  topRadius: 230,
  height: 1600,
  rimRadius: 210,
  rimTube: 60,
} as const

/** Where the volcanic biome stands it (ground x, z). */
export const VOLCANO_SITE = { x: 2400, z: -1500 } as const

/** Cone radius at height y (0 = base, VOLCANO.height = crater). */
export function coneRadius(y: number): number {
  const t = Math.min(1, Math.max(0, y / VOLCANO.height))
  return VOLCANO.baseRadius + (VOLCANO.topRadius - VOLCANO.baseRadius) * t
}

/** The holes the track rides through the flank (#867), world units: round the rails at the crossing, `centreUp` above them. */
export const CONE_HOLE = { radius: 30, centreUp: 8 } as const

export interface ConeCrossing {
  x: number
  y: number
  z: number
  t: number
  inward: boolean
}

/**
 * Where a track crosses the cone's surface (the volcano's base at `baseY`, at `VOLCANO_SITE`), in ride order: the rails'
 * point at each crossing, interpolated between the arc table's samples, its share of the track (`t`) and whether it goes in.
 */
export function coneCrossings(table: Pick<ArcTable, 't' | 'x' | 'y' | 'z' | 'count'>, baseY: number): ConeCrossing[] {
  const outside = (i: number) => {
    const up = table.y[i] - baseY
    if (up < 0 || up > VOLCANO.height) return Infinity
    return Math.hypot(table.x[i] - VOLCANO_SITE.x, table.z[i] - VOLCANO_SITE.z) - coneRadius(up)
  }
  const crossings: ConeCrossing[] = []
  let prev = outside(0)
  for (let i = 1; i < table.count; i++) {
    const gap = outside(i)
    if (Number.isFinite(prev) && Number.isFinite(gap) && prev > 0 !== gap > 0) {
      const u = prev / (prev - gap)
      const at = (a: ArrayLike<number>) => a[i - 1] + (a[i] - a[i - 1]) * u
      crossings.push({ x: at(table.x), y: at(table.y), z: at(table.z), t: at(table.t), inward: gap <= 0 })
    }
    prev = gap
  }
  return crossings
}

const BASE_ROCK = new THREE.Color(0x2a1510)
const HOT_ROCK = new THREE.Color(0x8a2410)
const RIM_ROCK = new THREE.Color(0x3a2018)
const RIM_MOLTEN = new THREE.Color(0xffa040)
/** Upper slopes: dim, just enough to lift the silhouette off the ash sky. */
const CONE_GLOW = 0.5
/** Crater lip: HDR, so Bloom picks it up. */
const RIM_GLOW = 6

const _c = new THREE.Color()

function addColourAndGlow(
  geo: THREE.BufferGeometry,
  paint: (i: number, out: THREE.Color) => number,
): void {
  const n = geo.attributes.position.count
  const colors = new Float32Array(n * 3)
  const glow = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    glow[i] = paint(i, _c)
    _c.toArray(colors, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.setAttribute('glow', new THREE.BufferAttribute(glow, 1))
  geo.deleteAttribute('uv')
}

/** Cone + crater rim in one geometry with `color` and `glow` attributes for `createTerrainMaterial`. Caller disposes. */
export function buildVolcanoRock(): THREE.BufferGeometry {
  const baseRadius = VOLCANO.baseRadius
  const topRadius = VOLCANO.topRadius
  const height = VOLCANO.height
  const rimRadius = VOLCANO.rimRadius
  const rimTube = VOLCANO.rimTube

  const cone = new THREE.CylinderGeometry(topRadius, baseRadius, height, 24, 10, true)
  cone.translate(0, height / 2, 0)
  const conePos = cone.attributes.position
  addColourAndGlow(cone, (i, out) => {
    const t = conePos.getY(i) / height
    const heat = t * t * t
    out.copy(BASE_ROCK).lerp(HOT_ROCK, heat)
    return CONE_GLOW * heat
  })

  const rim = new THREE.TorusGeometry(rimRadius, rimTube, 10, 24)
  rim.rotateX(-Math.PI / 2)
  rim.translate(0, height, 0)
  const rimPos = rim.attributes.position
  const rimNrm = rim.attributes.normal
  addColourAndGlow(rim, (i, out) => {
    // Inner and upper surface molten, so the top edge glows even seen from below
    const x = rimPos.getX(i), z = rimPos.getZ(i)
    const r = Math.hypot(x, z)
    const inward = -(rimNrm.getX(i) * x + rimNrm.getZ(i) * z) / r
    const molten = THREE.MathUtils.smoothstep(0.5 * inward + rimNrm.getY(i), -0.1, 0.6)
    out.copy(RIM_ROCK).lerp(RIM_MOLTEN, molten)
    return RIM_GLOW * molten
  })

  const merged = mergeGeometries([cone, rim])
  cone.dispose()
  rim.dispose()
  return merged
}

interface LavaStreak {
  /** Angle around the cone (radians, from +X towards +Z). */
  angle: number
  /** Lowest height the streak reaches. */
  bottomY: number
  /** Width at the crater; it tapers to half at the bottom. */
  width: number
}

/** On the side facing the ride: seen from the volcano at (2400, -1500), the track centre lies at angle ≈ 2.6. */
export const LAVA_STREAKS: readonly LavaStreak[] = [640, 360, 500, 320, 580].map((bottomY, i) => ({ angle: 1.6 + i * 0.55, bottomY, width: 105 - bottomY / 15 }))

/** The flat facets sit inside the true cone, so any lift clears them. */
const STREAK_LIFT = 12
export const STREAK_ROWS = 40

/** All streaks in one geometry for the lava shader; `uv.y` counts up from the bottom so the flow runs downhill. Caller disposes. */
export function buildLavaStreaks(): THREE.BufferGeometry {
  return coneRibbons(LAVA_STREAKS, STREAK_LIFT)
}

/** Ribbons lying `lift` over the cone from its rim down to each one's `bottomY`, bottom row first, `STREAK_ROWS` quads each. */
export function coneRibbons(ribbons: readonly { angle: number; bottomY: number; width: number }[], lift: number): THREE.BufferGeometry {
  const top = VOLCANO.height - VOLCANO.rimTube * 0.5
  const strips = ribbons.map(({ angle, bottomY, width }) => {
    const strip = new THREE.PlaneGeometry(1, 1, 1, STREAK_ROWS)
    const { position, uv } = strip.attributes
    const slant = Math.hypot(top - bottomY, coneRadius(top) - coneRadius(bottomY))
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / 2) / STREAK_ROWS // 0 = bottom, 1 = crater
      const y = bottomY + (top - bottomY) * t
      const r = coneRadius(y) + lift
      const a = angle + Math.sin(t * 5 + angle * 3) * 0.035 + ((i % 2) - 0.5) * ((width * (0.5 + 0.5 * t)) / r)
      position.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r)
      uv.setY(i, (t * slant) / width)
    }
    return strip
  })
  const geo = mergeGeometries(strips)
  strips.forEach((strip) => strip.dispose())
  return geo
}
