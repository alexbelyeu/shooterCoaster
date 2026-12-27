import * as THREE from 'three'
import { buildRingedRock } from '../../shared/ringedRock'
import { mergePainted, painted, paintedAt, paintedPolygon, pose } from '../../shared/paintedParts'
import { ARCH_DEPTH, ARCH_JITTER, ARCH_LEG_ANGLE, ARCH_TUBE, seaArchShape, type SeaArchSpec } from './seaArch'
import { KELP_HEIGHT, ROCK_CAP_RISE, ROCK_RINGS, STACK_CAP_RISE, STACK_RINGS } from './seaDimensions'

/** Ocean prop geometry with heights baked in: instances only get a uniform scale + yaw. */

const c = (hex: number) => new THREE.Color(hex)
/** The stacks' and the arch's stone, foot to top, and the moss on it. */
const LOWER = c(0x6c665c)
const UPPER = c(0xa39680)
const MOSS = c(0x6f9a44)

export function createSeaStackGeometry(): THREE.BufferGeometry {
  const ledge = c(0x7d8a52) // weathered moss on the ledges
  return buildRingedRock(
    STACK_RINGS,
    8,
    0.1,
    232,
    [LOWER, ledge, c(0x8f8471), ledge, UPPER, ledge, UPPER],
    MOSS,
    STACK_CAP_RISE,
  )
}

export function createBreachingRockGeometry(): THREE.BufferGeometry {
  return buildRingedRock(
    ROCK_RINGS,
    7,
    0.14,
    56,
    [c(0x3f4a49), c(0x56605a), c(0x6e6d62)],
    c(0x8b897c),
    ROCK_CAP_RISE,
  )
}

/** A brain-coral dome, a fan of branching coral and a few tube sponges. */
export function createCoralClusterGeometry(): THREE.BufferGeometry {
  const brain = painted(new THREE.IcosahedronGeometry(6, 0).scale(1, 0.6, 1), 0xff7a1f, [-3, 1.5, 2])
  const branches = Array.from({ length: 5 }, (_, i) => {
    const h = 11 + (i % 3) * 2.5
    const branch = new THREE.ConeGeometry(1.5, h, 5, 1, true)
    branch.translate(0, h / 2, 0).rotateZ(0.25 + (i % 2) * 0.25)
    return painted(branch, 0xff3b4e, [5, 0, -3], [0, (i / 5) * Math.PI * 2, 0])
  })
  const tubes = Array.from({ length: 3 }, (_, i) => {
    const h = 7 + i * 2
    return painted(new THREE.CylinderGeometry(1.8, 2.3, h, 5, 1, true), 0xffc21f, [-6 + i * 3.2, h / 2, -6 + (i % 2) * 2.5])
  })
  const geo = mergePainted([brain, ...branches, ...tubes])
  geo.computeVertexNormals() // flat, a facet a face
  return geo
}

/** Three twisting blades, rooted at y = 0; the kelp's material sways them more the higher up they are. */
export function createKelpClumpGeometry(): THREE.BufferGeometry {
  const base = c(0x4f6e1e)
  const tip = c(0xd2df4e)
  const color = new THREE.Color()
  const blade = (x: number, z: number, h: number, twist: number, yaw: number) => {
    const ribbon = new THREE.PlaneGeometry(2, h, 1, 5).translate(0, h / 2, 0)
    const pos = ribbon.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) / h
      const a = yaw + twist * t
      const out = pos.getX(i) * (1.6 * Math.sin(Math.PI * (0.15 + t * 0.7)) + 0.3)
      const lean = t * t * 3
      pos.setXYZ(i, x + Math.cos(yaw) * lean + Math.cos(a) * out, t * h, z + Math.sin(yaw) * lean + Math.sin(a) * out)
    }
    return paintedAt(ribbon, (_x, y) => color.copy(base).lerp(tip, y / KELP_HEIGHT), new THREE.Matrix4())
  }
  const geo = mergePainted([blade(0, 0, KELP_HEIGHT, 1.2, 0), blade(3, 2, KELP_HEIGHT * 0.8, -1, 2.1), blade(-2.5, 2.5, KELP_HEIGHT * 0.65, 0.9, 4.2)])
  geo.computeVertexNormals() // flat, a facet a face
  return geo
}

/** Nose along +z, wings out along x; its material flaps them from the shoulder. */
export function createGullGeometry(): THREE.BufferGeometry {
  return mergePainted([
    painted(new THREE.OctahedronGeometry(1, 0).scale(1.3, 1.1, 6), 0xf4f6f8),
    ...[-1, 1].flatMap((s) => [
      paintedPolygon([s, 0.3, 2.2, s * 9, 1.6, 1.2, s, 0.3, -1.6, s, 0.3, -1.6, s * 9, 1.6, 1.2, s * 9, 1.6, -2], 0xc4ccd4),
      paintedPolygon([s * 9, 1.6, 1.2, s * 18, -0.4, -3.5, s * 9, 1.6, -2], 0x26292c),
    ]),
  ])
}

/** A humpback `length` long, centred on its middle, nose along +z: dark back, pale belly, long flippers, flukes. */
export function createWhaleGeometry(length: number): THREE.BufferGeometry {
  // The body turned on a lathe, nose to tail: widest a third of the way back, a little deeper than wide.
  const profile = Array.from({ length: 10 }, (_, i) => {
    const s = i / 9
    return new THREE.Vector2(0.128 * Math.sin(Math.PI * s ** 0.75), 0.5 - 0.95 * s)
  })
  const body = paintedAt(
    new THREE.LatheGeometry(profile, 10),
    (x, _y, z) => {
      const up = -z / Math.hypot(x, z)
      return up > 0.45 ? 0x1f3550 : up > -0.35 ? 0x35546e : 0xd9e6e8
    },
    pose([0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.85]),
  )
  // Long swept-back flippers; flukes and a small dorsal hump (the material is double-sided).
  const flippers = paintedPolygon([
    0.1, -0.03, 0.2, 0.36, -0.1, -0.02, 0.1, -0.03, 0.1,
    -0.1, -0.03, 0.2, -0.36, -0.1, -0.02, -0.1, -0.03, 0.1,
  ], 0x35546e)
  const flukes = paintedPolygon([
    0, 0.005, -0.42, 0.2, 0.012, -0.54, 0, 0.005, -0.5,
    0, 0.005, -0.42, -0.2, 0.012, -0.54, 0, 0.005, -0.5,
    0, 0.082, -0.17, 0, 0.075, -0.27, 0, 0.12, -0.25,
  ], 0x1f3550)
  return mergePainted([body, flippers, flukes]).scale(length, length, length)
}

/** The sea arch's rock (`seaArch.ts`), built round its centre: position it at `spec.x, centreY, spec.z`. */
export function createSeaArchGeometry(spec: SeaArchSpec): THREE.BufferGeometry {
  const { radius } = seaArchShape(spec)
  const torus = new THREE.TorusGeometry(radius, ARCH_TUBE, 7, 22, Math.PI + 2 * ARCH_LEG_ANGLE)
  torus.rotateZ(-ARCH_LEG_ANGLE)
  torus.scale(1, 1, ARCH_DEPTH)
  torus.rotateY(spec.heading)
  // The same knock for the same corner on both sides of a seam: a hash of where it is.
  const pos = torus.getAttribute('position')
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const h = Math.sin(Math.round(v.x) * 12.9898 + Math.round(v.y) * 78.233 + Math.round(v.z) * 37.719) * 43758.5453
    const rnd = (k: number) => ((h * k) % 1 + 1) % 1 - 0.5
    pos.setXYZ(i, v.x + rnd(1) * 2 * ARCH_JITTER, v.y + rnd(7) * 2 * ARCH_JITTER, v.z + rnd(13) * 2 * ARCH_JITTER)
  }
  const col = new THREE.Color()
  // One colour a face: by its height, moss where it faces the sky up top.
  const geo = paintedAt(
    torus,
    (_x, y) => {
      col.copy(LOWER).lerp(UPPER, THREE.MathUtils.clamp((y + radius * 0.5) / (radius * 1.5 + ARCH_TUBE), 0, 1))
      return y > radius ? col.lerp(MOSS, 0.7) : col
    },
    new THREE.Matrix4(),
  )
  geo.computeVertexNormals()
  return geo
}
