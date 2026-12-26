import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { clamp01 } from '@/utils/ease'
import { HALL_COLORS, HEADFRAME } from './config'
import type { Beam, Crystal } from './mineLayout'

// The Haunted Mine's prop geometry (#1184): unit pieces its instanced meshes scale into place, and the headframe's wheel.

const UP = new THREE.Vector3(0, 1, 0)
const _a = new THREE.Vector3()
const _d = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()

/** A unit piece grown along +y from its foot, placed from `at` along unit `dir`, `length` long and `width` across. */
function along(at: readonly number[], dir: THREE.Vector3, length: number, width: number): THREE.Matrix4 {
  _q.setFromUnitVectors(UP, dir)
  return new THREE.Matrix4().compose(_a.set(at[0], at[1], at[2]), _q, _s.set(width, length, width))
}

/** A unit square timber, its foot at the origin, 1 long up +y. */
export function unitBeam(): THREE.BufferGeometry {
  return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
}

export function beamMatrix(b: Beam): THREE.Matrix4 {
  _d.set(b.b[0] - b.a[0], b.b[1] - b.a[1], b.b[2] - b.a[2])
  const length = _d.length()
  return along(b.a, _d.normalize(), length, b.thick)
}

/** How far a lantern's light reaches along the timbers, and how bright it is at the lantern. */
const TIMBER_LIGHT = { reach: 160, strength: 2.4 } as const

/**
 * The lanterns' warm light on a timber (#2173), baked once: falling off with the square of the share of `TIMBER_LIGHT.reach`
 * from each lantern to the nearest point of the beam, summed. The shaft's and the trestle's posts by a lantern catch its
 * light instead of standing black against the rock.
 */
export function timberLight(b: Beam, lanterns: readonly (readonly number[])[]): number {
  const dx = b.b[0] - b.a[0]
  const dy = b.b[1] - b.a[1]
  const dz = b.b[2] - b.a[2]
  const len2 = dx * dx + dy * dy + dz * dz || 1
  let light = 0
  for (const l of lanterns) {
    const k = clamp01(((l[0] - b.a[0]) * dx + (l[1] - b.a[1]) * dy + (l[2] - b.a[2]) * dz) / len2)
    const d = Math.hypot(b.a[0] + dx * k - l[0], b.a[1] + dy * k - l[1], b.a[2] + dz * k - l[2])
    const f = Math.max(0, 1 - d / TIMBER_LIGHT.reach)
    light += TIMBER_LIGHT.strength * f * f
  }
  return light
}

/**
 * A unit crystal: a hexagonal prism with a pointed tip, its foot at the origin, 1 tall and 1 across. Lit in its colours:
 * each facet a shade of its own, the tip brightest, the foot dark where it grows out of the rock.
 */
export function unitCrystal(): THREE.BufferGeometry {
  const prism = new THREE.CylinderGeometry(1, 0.8, 0.74, 6, 1, true).translate(0, 0.37, 0)
  const tip = new THREE.ConeGeometry(1, 0.26, 6, 1, true).translate(0, 0.87, 0)
  const shade = (x: number, y: number, z: number) => {
    const facet = 0.75 + 0.25 * Math.sin(Math.atan2(z, x) * 3 + 1)
    return new THREE.Color().setScalar(facet * (0.45 + 0.55 * Math.min(1, y / 0.8)))
  }
  return mergePainted([paintedAt(prism, shade, pose([0, 0, 0])), paintedAt(tip, shade, pose([0, 0, 0]))])
}

export function crystalMatrix(c: Crystal): THREE.Matrix4 {
  return along(c.at, _d.set(c.dir[0], c.dir[1], c.dir[2]), c.height, c.radius)
}

/** An oil lantern: a brass cap and foot round a glowing glass, ~6 tall, hung from its top. */
export function lanternGeometry(): THREE.BufferGeometry {
  return mergePainted([
    painted(new THREE.CylinderGeometry(1.6, 1.6, 3.6, 6), HALL_COLORS.lantern, [0, -3.4, 0]),
    painted(new THREE.ConeGeometry(2.2, 1.6, 6), 0x3a2a1a, [0, -0.9, 0]),
    painted(new THREE.CylinderGeometry(2, 2, 0.8, 6), 0x3a2a1a, [0, -5.6, 0]),
  ])
}

/**
 * An ore cart: a tapered iron tub on four wheels, rusty, a heap of ore in it (or, `ore` false, empty for a skeleton
 * miner to sit in, #1339), ~22 long; +z along its rails.
 */
export function cartGeometry(ore = true): THREE.BufferGeometry {
  const tub = new THREE.BoxGeometry(14, 10, 22)
  const p = tub.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) * 0.75, p.getY(i), p.getZ(i) * 0.85)
  return mergePainted([
    painted(tub, HALL_COLORS.cart, [0, 11, 0]),
    ...(ore ? [painted(new THREE.DodecahedronGeometry(6.5, 0), 0x2a2228, [0, 15, 0])] : []),
    painted(new THREE.BoxGeometry(15, 1.2, 23), 0x8a3a22, [0, 16, 0]),
    ...[-7, 7].flatMap((z) => [-6, 6].map((x) => painted(new THREE.CylinderGeometry(3, 3, 1.6, 10), 0x2a2624, [x, 3.5, z], [0, 0, Math.PI / 2]))),
  ])
}

/** The headframe's sheave wheel: an iron rim and hub, eight spokes, facing the rider climbing the lift (its plane x-y). */
export function wheelGeometry(): THREE.BufferGeometry {
  const r = HEADFRAME.radius
  const spokes = Array.from({ length: 8 }, (_, k) =>
    painted(new THREE.BoxGeometry(3, r * 2, 2.4), 0x3a3230, [0, 0, 0], [0, 0, (k * Math.PI) / 8]),
  )
  return mergePainted([
    painted(new THREE.TorusGeometry(r, 4.5, 6, 36), 0x4a3e38, [0, 0, 0]),
    painted(new THREE.TorusGeometry(r - 7, 2, 4, 36), 0x6a4a30, [0, 0, 0]),
    painted(new THREE.CylinderGeometry(9, 9, 12, 10), 0x2a2420, [0, 0, 0], [Math.PI / 2, 0, 0]),
    ...spokes,
  ])
}
