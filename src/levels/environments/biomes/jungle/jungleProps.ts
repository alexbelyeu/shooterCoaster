import * as THREE from 'three'
import { mergePainted, painted, paintedAt, paintedPolygon, pose } from '@/levels/environments/shared/paintedParts'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Prop, Shaft, VineGate } from './jungleLayout'
import { CLIFF } from './config'
import { withFronds, wrapNormals } from './foliageGeometry'
import { ROPE_BRIDGE, postFoot } from './ropeBridge'
import { GATE, SHRINE, SHRINE_FRAME } from './sluice'

// Jungle Ruins' undergrowth, giants, vines and carved stone (#1193): vertex-coloured, a few dozen triangles each so a
// thousand of them stay one cheap draw; the stone flat-shaded, the leaves soft (`foliageGeometry.ts`, #2014).

export const STONE = '#8a8468'
export const STONE_DARK = '#5f5d4a'
export const MOSS = '#3f6a24'
const SHADOW = '#2a2a20'
/** The rope bridge's planks and posts (#1417). */
export const BRIDGE_WOOD = '#7a5432'
const VINE = '#3a4a1e'
const LEAF = '#3c8a2a'

/**
 * A fern, unit reach and about half that high: five fronds arching out and drooping at their tips, two triangles each,
 * lit as one plant and cut into leaflets by its material (`withFronds`, #2014).
 */
export function fernGeometry(): THREE.BufferGeometry {
  const corners: number[] = []
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + (k % 2) * 0.3
    const c = Math.cos(a)
    const s = Math.sin(a)
    const side = 0.2
    const mid = 0.5
    const left = [c * mid - s * side, 0.42, s * mid + c * side]
    const right = [c * mid + s * side, 0.42, s * mid - c * side]
    const tip = [c, 0.12, s]
    const base = [0, 0.05, 0]
    corners.push(...base, ...left, ...tip, ...base, ...tip, ...right)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3))
  g.computeVertexNormals()
  // Alternate fronds lighter, so the fan reads as leaves, not a disc
  const fern = paintedAt(g, (x, _y, z) => (Math.round(Math.atan2(z, x) * 0.8) % 2 === 0 ? '#3f9a2c' : '#2f7a24'), new THREE.Matrix4())
  return withFronds(wrapNormals(fern, 1, 0.8), 5)
}

/** A broadleaf clump, unit radius on the ground, one soft mass of leaves (#2014). */
export function shrubGeometry(): THREE.BufferGeometry {
  return wrapNormals(paintedAt(new THREE.IcosahedronGeometry(1, 0), '#2c6a24', pose([0, 0.55, 0], [0, 0, 0], [1, 0.75, 1])), 0.75)
}

/** A buttress-rooted giant, unit height: a slim trunk on four root fins, two layers of crown. */
export function giantGeometry(): THREE.BufferGeometry {
  const parts = [paintedAt(new THREE.CylinderGeometry(0.028, 0.045, 0.9, 6, 1, true), '#5c4a34', pose([0, 0.45, 0]))]
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4
    const c = Math.cos(a)
    const s = Math.sin(a)
    parts.push(paintedPolygon([c * 0.03, 0.24, s * 0.03, c * 0.15, -0.02, s * 0.15, c * 0.02, -0.02, s * 0.02], '#4e3f2c'))
  }
  const crowns: [number, number, number, number, string][] = [
    [0, 0.94, 0, 0.3, '#2c6a22'],
    [0.16, 0.8, 0.08, 0.2, '#357a26'],
    [-0.14, 0.68, -0.1, 0.18, '#24581d'],
  ]
  const crown = crowns.map(([x, y, z, r, color]) => paintedAt(new THREE.IcosahedronGeometry(1, 0), color, pose([x, y, z], [0, x * 4, 0], [r, r * 0.42, r])))
  parts.push(wrapNormals(mergePainted(crown), 0.6))
  return mergePainted(parts)
}

/** Wet stone, unit radius: a knobbly boulder, moss on its crown, sunk by whoever places it. */
export function rockGeometry(): THREE.BufferGeometry {
  const g = new THREE.DodecahedronGeometry(1, 0)
  const pos = g.attributes.position
  // Squash and skew by position (not by vertex), so shared corners move together and the rock stays closed
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const k = 1 + 0.18 * Math.sin(x * 5.1 + z * 3.7)
    pos.setXYZ(i, x * k * 1.2, y * 0.7 * k, z * k)
  }
  g.computeVertexNormals()
  return paintedAt(g, (_x, y) => (y > 0.35 ? MOSS : y > -0.1 ? STONE_DARK : SHADOW), new THREE.Matrix4())
}

/** A carved head, unit high, its face to +z, sunk to its cheeks: headdress, brow, shut eyes, a broad nose. */
export function headGeometry(): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number, color: string, at: [number, number, number]) =>
    painted(new THREE.BoxGeometry(w, h, d), color, at)
  return mergePainted([
    box(0.8, 1, 0.74, STONE, [0, 0.5, 0]),
    box(1.0, 0.16, 0.86, MOSS, [0, 1.06, -0.02]),
    box(0.84, 0.1, 0.12, STONE_DARK, [0, 0.72, 0.4]),
    box(0.2, 0.06, 0.06, SHADOW, [-0.2, 0.62, 0.38]),
    box(0.2, 0.06, 0.06, SHADOW, [0.2, 0.62, 0.38]),
    box(0.16, 0.3, 0.16, STONE, [0, 0.45, 0.42]),
    box(0.4, 0.06, 0.06, SHADOW, [0, 0.22, 0.38]),
    box(0.1, 0.36, 0.22, STONE_DARK, [-0.45, 0.55, 0]),
    box(0.1, 0.36, 0.22, STONE_DARK, [0.45, 0.55, 0]),
  ]).translate(0, -0.38, 0)
}

const STEPS = 8

/** A stone stair, unit rise, `run` deep and 24 wide: its foot at the origin, climbing away from +z, a plinth each side. */
export function stairGeometry(run: number): THREE.BufferGeometry {
  const tread = run / STEPS
  const parts: THREE.BufferGeometry[] = []
  for (let k = 0; k < STEPS; k++) {
    const top = (k + 1) / STEPS
    const bottom = -0.35
    parts.push(painted(new THREE.BoxGeometry(24, top - bottom, tread), k % 3 === 2 ? MOSS : STONE, [0, (top + bottom) / 2, -(k + 0.5) * tread]))
  }
  for (const x of [-14, 14]) parts.push(painted(new THREE.BoxGeometry(4, 0.6, 5), STONE_DARK, [x, 0.15, -2.5]))
  return mergePainted(parts)
}

/** A stair's placement: turned to the rails, its rise in y only. */
export function stairMatrix(p: Prop): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(p.x, p.y, p.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw),
    new THREE.Vector3(1, p.scale, 1),
  )
}

const _up = new THREE.Vector3(0, 1, 0)

/** Stood on a slope: turned `yaw`, leant `lean` of the way to the ground's normal, sunk `sink` of its scale. */
export function slopeMatrix(
  p: { x: number; y: number; z: number },
  groundFn: HeightFunction,
  yaw: number,
  scale: number,
  lean: number,
  sink: number,
): THREE.Matrix4 {
  const d = 4
  const normal = new THREE.Vector3(groundFn(p.x - d, p.z) - groundFn(p.x + d, p.z), 2 * d, groundFn(p.x, p.z - d) - groundFn(p.x, p.z + d)).normalize()
  const tilt = new THREE.Quaternion().setFromUnitVectors(_up, _up.clone().lerp(normal, lean).normalize())
  const q = tilt.multiply(new THREE.Quaternion().setFromAxisAngle(_up, yaw))
  return new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y - sink * scale, p.z), q, new THREE.Vector3(scale, scale, scale))
}

/** A three-sided strand from `a` to `b`, `r` thick. */
function strand(a: THREE.Vector3, b: THREE.Vector3, r: number, color: string): THREE.BufferGeometry {
  const len = a.distanceTo(b)
  const g = new THREE.CylinderGeometry(r, r * 0.8, len, 3, 1, true)
  const q = new THREE.Quaternion().setFromUnitVectors(_up, b.clone().sub(a).normalize())
  return paintedAt(g, color, new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q, new THREE.Vector3(1, 1, 1)))
}

/** A leaf hung at `p`, `size` long, turned `yaw`. */
function leaf(p: THREE.Vector3, size: number, yaw: number): THREE.BufferGeometry {
  return paintedPolygon(
    [0, 0, 0, size * 0.35, -size * 0.5, 0.1, 0, -size, 0, 0, 0, 0, 0, -size, 0, -size * 0.35, -size * 0.5, -0.1],
    LEAF,
  ).applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(_up, yaw), new THREE.Vector3(1, 1, 1)))
}

/** Every gate's vines and strands, leaves along them, in world space: one geometry. */
export function vinesGeometry(gates: readonly VineGate[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const v = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, p.y, p.z)
  let n = 0
  for (const gate of gates) {
    for (const rope of gate.ropes) {
      for (let k = 1; k < rope.length; k++) {
        const a = v(rope[k - 1])
        const b = v(rope[k])
        parts.push(strand(a, b, 0.7, VINE))
        parts.push(leaf(a.lerp(b, 0.5), 3.2, n++ * 2.1))
      }
    }
    for (const [top, bottom] of gate.strands) {
      const a = v(top)
      const b = v(bottom)
      parts.push(strand(a, b, 0.4, VINE))
      parts.push(leaf(b, 2.6, n++ * 2.1), leaf(a.lerp(b, 0.5), 2.6, n++ * 2.1))
    }
  }
  return mergePainted(parts)
}

/**
 * God rays: each shaft two crossed strips up the sun's direction from its foot, the sunlight's `tint` down its middle
 * fading to black at its edges and top, for an additive material (no shader, no volumetrics).
 */
export function raysGeometry(
  shafts: readonly Shaft[],
  sunDir: readonly [number, number, number],
  tint: THREE.ColorRepresentation,
): THREE.BufferGeometry {
  const axis = new THREE.Vector3(...sunDir).normalize()
  const across = axis.clone().cross(_up).normalize()
  const sides = [across, across.clone().cross(axis)]
  const glow = new THREE.Color(tint).multiplyScalar(0.2)
  const position: number[] = []
  const color: number[] = []
  for (const s of shafts) {
    const foot = new THREE.Vector3(s.x, s.y, s.z)
    const top = foot.clone().addScaledVector(axis, s.height)
    for (const side of sides) {
      for (const [x0, x1] of [[-1, 0], [0, 1]]) {
        const corners = [[x0, foot], [x1, foot], [x1, top], [x0, foot], [x1, top], [x0, top]] as const
        for (const [x, at] of corners) {
          position.push(...at.clone().addScaledVector(side, x * s.width).toArray())
          const k = x === 0 && at === foot ? 1 : 0
          color.push(glow.r * k, glow.g * k, glow.b * k)
        }
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  return g
}

/** Level 8's rope bridge (#1417): its four carved posts, two on each rim, feet sunk into the ground. Static, so they join the temple's stone mesh. */
export function bridgePostsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const post = ROPE_BRIDGE.postHeight
  for (const side of [-1, 1]) {
    const near = postFoot(side, { x: 0, y: 0, z: 0 })
    for (const [x, y, z] of [[near.x, near.y, near.z], [near.x, ROPE_BRIDGE.far.y, ROPE_BRIDGE.far.z + 10]]) {
      parts.push(painted(new THREE.CylinderGeometry(3.2, 4.2, post + 24, 7), BRIDGE_WOOD, [x, y + (post - 24) / 2, z]))
      // A carved cap: the jungle's temple stone, a squat knob over the rope.
      parts.push(painted(new THREE.CylinderGeometry(5.5, 4, 6, 7), STONE, [x, y + post + 3, z]))
    }
  }
  return mergePainted(parts)
}

/** A world matrix in a frame at `origin`, turned `yaw` about +y (its +z out from the cliff, +x across). */
function frame(origin: THREE.Vector3, yaw: number): THREE.Matrix4 {
  return pose([origin.x, origin.y, origin.z], [0, yaw, 0])
}

/** Level 8's sluice gate (#1416): where its slab stands, on the cliff's lip. */
export function sluiceGateFoot(): THREE.Vector3 {
  return new THREE.Vector3(CLIFF.x + Math.sin(GATE.bearing) * GATE.radius, GATE.foot, CLIFF.z + Math.cos(GATE.bearing) * GATE.radius)
}

/**
 * The sluice gate's posts, sill and lintel on the cliff's top, and the shrine's ledge, pillars and lintel at its foot (#1416), in world
 * space. Static, so they join the temple's stone mesh; `SluiceShrine` draws the parts that move or glow.
 */
export function sluiceStoneGeometry(): THREE.BufferGeometry {
  const gate = frame(sluiceGateFoot(), GATE.bearing)
  const shrine = frame(new THREE.Vector3(SHRINE_FRAME.x, SHRINE_FRAME.y, SHRINE_FRAME.z), SHRINE.bearing)
  const at = (m: THREE.Matrix4, geo: THREE.BufferGeometry, color: string, p: [number, number, number]) => paintedAt(geo, color, m.clone().multiply(pose(p)))
  const { width, postHeight } = GATE
  const { halfWidth, height } = SHRINE
  return mergePainted([
    at(gate, new THREE.BoxGeometry(width + 44, 10, 34), STONE_DARK, [0, 5, 0]),
    at(gate, new THREE.BoxGeometry(18, postHeight, 24), STONE, [-(width / 2 + 9), postHeight / 2, 0]),
    at(gate, new THREE.BoxGeometry(18, postHeight, 24), STONE, [width / 2 + 9, postHeight / 2, 0]),
    at(gate, new THREE.BoxGeometry(width + 56, 16, 30), STONE, [0, postHeight + 8, 0]),
    at(gate, new THREE.BoxGeometry(44, 14, 22), STONE_DARK, [0, postHeight + 23, 0]),
    at(gate, new THREE.BoxGeometry(width + 60, 3, 32), MOSS, [0, postHeight + 17.5, 0]),
    at(shrine, new THREE.BoxGeometry(2 * halfWidth + 30, 8, 26), STONE_DARK, [0, 4, 9]),
    at(shrine, new THREE.BoxGeometry(14, height, 12), STONE, [-(halfWidth + 7), height / 2, 6]),
    at(shrine, new THREE.BoxGeometry(14, height, 12), STONE, [halfWidth + 7, height / 2, 6]),
    at(shrine, new THREE.BoxGeometry(2 * halfWidth + 40, 14, 18), STONE, [0, height + 7, 6]),
    at(shrine, new THREE.BoxGeometry(2 * halfWidth + 16, 4, 2), '#b8892a', [0, height + 2, 15]),
  ])
}
