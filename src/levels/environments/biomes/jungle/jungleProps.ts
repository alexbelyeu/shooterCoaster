import { ADDITIVE } from '@/levels/environments/shared/lampGlow'
import * as THREE from 'three'
import { geometryOf, mergePainted, painted, paintedBox, paintedPolygon, pose, strand, vec, type Paint } from '@/levels/environments/shared/paintedParts'
import type { AtmosphereConfig } from '../../atmosphere'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Shaft, VineGate } from './jungleLayout'
import type { StranglerFig } from './stranglerFig'
import type { FallenGiant } from './fallenGiant'
import { CLIFF } from './config'
import { withFronds, wrapNormals } from './foliageGeometry'
import { ROPE_BRIDGE, postFoot } from './ropeBridge'
import { GATE, GATE_BEARING, SHRINE, SHRINE_BEARING, SHRINE_FRAME } from './sluice'

// Jungle Ruins' undergrowth, giants, vines and carved stone (#1193): vertex-coloured, a few dozen triangles each so a
// thousand of them stay one cheap draw; the stone flat-shaded, the leaves soft (`foliageGeometry.ts`, #2014).

export const STONE = '#8a8468'
export const STONE_DARK = '#5f5d4a'
export const MOSS = '#3f6a24'
const SHADOW = '#2a2a20'
/** The rope bridge's planks and posts (#1417). */
export const BRIDGE_WOOD = '#7a5432'
export const BARK = '#5c4a34'
const BARK_DARK = '#4e3f2c'
const BARK_PALE = '#b08c60'
const VINE = '#3a4a1e'
const LEAF = '#3c8a2a'

/** A frond's two triangles from its base to its tip: how far out, how high and how far to its side each corner is. */
const FROND = [[0, 0.05, 0], [0.5, 0.42, 0.2], [1, 0.12, 0], [0, 0.05, 0], [1, 0.12, 0], [0.5, 0.42, -0.2]] as const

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
    for (const [out, y, side] of FROND) corners.push(c * out - s * side, y, s * out + c * side)
  }
  const g = geometryOf({ position: corners })
  g.computeVertexNormals()
  // Alternate fronds lighter, so the fan reads as leaves, not a disc
  const fern = painted(g, (x, _y, z) => (Math.round(Math.atan2(z, x) * 0.8) % 2 === 0 ? '#3f9a2c' : '#2f7a24'))
  return withFronds(wrapNormals(fern, 1, 0.8), 5)
}

/** A broadleaf clump, unit radius on the ground, one soft mass of leaves (#2014). */
export function shrubGeometry(): THREE.BufferGeometry {
  return wrapNormals(painted(new THREE.IcosahedronGeometry(), '#2c6a24', [0, 0.55, 0], [0, 0, 0], [1, 0.75, 1]), 0.75)
}

/** A buttress-rooted giant, unit height: a slim trunk on four root fins, two layers of crown. */
export function giantGeometry(): THREE.BufferGeometry {
  const parts = [painted(new THREE.CylinderGeometry(0.028, 0.045, 0.9, 6, 1, true), BARK, [0, 0.45, 0])]
  for (let k = 0; k < 4; k++) parts.push(paintedPolygon([0.03, 0.24, 0, 0.15, -0.02, 0, 0.02, -0.02, 0], BARK_DARK).rotateY(-(k / 4) * Math.PI * 2 - 0.4))
  const crowns: [number, number, number, number, string][] = [
    [0, 0.94, 0, 0.3, '#2c6a22'],
    [0.16, 0.8, 0.08, 0.2, '#357a26'],
    [-0.14, 0.68, -0.1, 0.18, '#24581d'],
  ]
  const crown = crowns.map(([x, y, z, r, color]) => painted(new THREE.IcosahedronGeometry(), color, [x, y, z], [0, x * 4, 0], [r, r * 0.42, r]))
  parts.push(wrapNormals(mergePainted(crown), 0.6))
  return mergePainted(parts)
}

/** Wet stone, unit radius: a knobbly boulder, moss on its crown, sunk by whoever places it. */
export function rockGeometry(): THREE.BufferGeometry {
  const g = new THREE.DodecahedronGeometry()
  const pos = g.attributes.position
  const p = new THREE.Vector3()
  // Squash and skew by position (not by vertex), so shared corners move together and the rock stays closed
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    p.multiplyScalar(1 + 0.18 * Math.sin(p.x * 5.1 + p.z * 3.7)).toArray(pos.array, 3 * i)
  }
  g.scale(1.2, 0.7, 1)
  g.computeVertexNormals()
  return painted(g, (_x, y) => (y > 0.35 ? MOSS : y > -0.1 ? STONE_DARK : SHADOW))
}

/** A carved head, unit high, its face to +z, sunk to its cheeks: headdress, brow, shut eyes, a broad nose. */
export function headGeometry(): THREE.BufferGeometry {
  return mergePainted([
    paintedBox(STONE, [0, 0.5, 0], [0.8, 1, 0.74]),
    paintedBox(MOSS, [0, 1.06, -0.02], [1.0, 0.16, 0.86]),
    paintedBox(STONE_DARK, [0, 0.72, 0.4], [0.84, 0.1, 0.12]),
    paintedBox(SHADOW, [-0.2, 0.62, 0.38], [0.2, 0.06, 0.06]),
    paintedBox(SHADOW, [0.2, 0.62, 0.38], [0.2, 0.06, 0.06]),
    paintedBox(STONE, [0, 0.45, 0.42], [0.16, 0.3, 0.16]),
    paintedBox(SHADOW, [0, 0.22, 0.38], [0.4, 0.06, 0.06]),
    paintedBox(STONE_DARK, [-0.45, 0.55, 0], [0.1, 0.36, 0.22]),
    paintedBox(STONE_DARK, [0.45, 0.55, 0], [0.1, 0.36, 0.22]),
  ]).translate(0, -0.38, 0)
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
  return new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y - sink * scale, p.z), q, new THREE.Vector3().setScalar(scale))
}

/** A leaf hung at `p`, `size` long, turned `yaw`. */
function leaf(p: THREE.Vector3, size: number, yaw: number): THREE.BufferGeometry {
  return paintedPolygon(
    [0, 0, 0, size * 0.35, -size * 0.5, 0.1, 0, -size, 0, 0, 0, 0, 0, -size, 0, -size * 0.35, -size * 0.5, -0.1],
    LEAF,
  ).rotateY(yaw).translate(p.x, p.y, p.z)
}

/** The fallen giant's wood (`fallenGiant.ts`): its bark painted paler under its belly, where no sun reaches. */
export function fallenWood({ trunk, roots }: FallenGiant): THREE.BufferGeometry[] {
  const logs = trunk.slice(1).map(([end, r1], k) => {
    const [start, r0] = trunk[k]
    const [a, b] = [vec(start), vec(end)]
    const along = b.clone().sub(a).setY(0).normalize()
    const paint: Paint = (x, _y, z) => {
      // Laid down by the shortest turn, the cylinder's side facing back along the trunk ends on top
      const up = -(x * along.x + z * along.z) / r0
      if (up > 0.6) return MOSS
      const ridge = (Math.round((Math.atan2(z, x) / Math.PI) * 6) + k) % 2 === 0
      return up < -0.4 ? (ridge ? BARK_PALE : BRIDGE_WOOD) : ridge ? BARK : BARK_DARK
    }
    return strand(a, b, r0, paint, 12, r1 / r0, k > 0 && k < trunk.length - 2)
  })
  return [...logs, ...roots.map(([a, b, r], k) => strand(vec(a), vec(b), r, k % 2 ? BARK : BARK_DARK, 6, 0.4))]
}

/** Every gate's vines and strands, leaves along them, and the strangler fig's `limbs`, in world space: one geometry. */
export function vinesGeometry(gates: readonly Pick<VineGate, 'ropes' | 'strands'>[], limbs: StranglerFig['limbs']): THREE.BufferGeometry {
  const parts = limbs.map(([a, b, r]) => strand(vec(a), vec(b), r, BRIDGE_WOOD, 6))
  let n = 0
  for (const gate of gates) {
    for (const rope of gate.ropes) {
      for (let k = 1; k < rope.length; k++) {
        const a = vec(rope[k - 1])
        const b = vec(rope[k])
        parts.push(strand(a, b, 0.7, VINE))
        parts.push(leaf(a.lerp(b, 0.5), 3.2, n++ * 2.1))
      }
    }
    for (const [top, bottom] of gate.strands) {
      const a = vec(top)
      const b = vec(bottom)
      parts.push(strand(a, b, 0.4, VINE))
      parts.push(leaf(b, 2.6, n++ * 2.1), leaf(a.lerp(b, 0.5), 2.6, n++ * 2.1))
    }
  }
  return mergePainted(parts)
}

/** God rays (`raysGeometry`) through the day's sun, with their material, faded by its opacity. */
export const sunShafts = (shafts: readonly Shaft[], { sunDirection, sunLightColor }: Pick<AtmosphereConfig, 'sunDirection' | 'sunLightColor'>) => ({
  geometry: raysGeometry(shafts, sunDirection, sunLightColor),
  material: new THREE.MeshBasicMaterial({ vertexColors: true, ...ADDITIVE, fog: false, side: THREE.DoubleSide }),
})

/**
 * God rays: each shaft two crossed strips up the sun's direction from its foot, the sunlight's `tint` down its middle
 * fading to black at its edges and top, for an additive material (no shader, no volumetrics).
 */
function raysGeometry(
  shafts: readonly Shaft[],
  sunDir: readonly [number, number, number],
  tint: THREE.ColorRepresentation,
): THREE.BufferGeometry {
  const axis = new THREE.Vector3(...sunDir).normalize()
  const across = axis.clone().cross(_up).normalize()
  const sides = [across, across.clone().cross(axis)]
  const glow = new THREE.Color(tint).multiplyScalar(0.2)
  return mergePainted(shafts.flatMap((s) => sides.map((side) => {
    const g = new THREE.PlaneGeometry(2 * s.width, s.height, 2)
    const color = new Float32Array(18)
    glow.toArray(color, 12) // the middle of its foot
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    return g.applyMatrix4(new THREE.Matrix4().makeBasis(side, axis, side.clone().cross(axis)).setPosition(vec(s).addScaledVector(axis, s.height / 2)))
  })))
}

/** Level 8's rope bridge (#1417): its four carved posts, two on each rim, feet sunk into the ground and tops under their caps, so both ends are open. Static, so they join the temple's stone mesh. */
export function bridgePostsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const post = ROPE_BRIDGE.postHeight
  for (const side of [-1, 1]) {
    const near = postFoot(side, { x: 0, y: 0, z: 0 })
    for (const [x, y, z] of [[near.x, near.y, near.z], [near.x, ROPE_BRIDGE.far.y, ROPE_BRIDGE.far.z + 10]]) {
      parts.push(painted(new THREE.CylinderGeometry(3.2, 4.2, post + 24, 7, 1, true), BRIDGE_WOOD, [x, y + (post - 24) / 2, z]))
      // A carved cap: the jungle's temple stone, a squat knob over the rope.
      parts.push(painted(new THREE.CylinderGeometry(5.5, 4, 6, 7), STONE, [x, y + post + 3, z]))
    }
  }
  return mergePainted(parts)
}

/** Level 8's sluice gate (#1416): where its slab stands, on the cliff's lip. */
export function sluiceGateFoot(): THREE.Vector3 {
  return new THREE.Vector3(CLIFF.x + Math.sin(GATE_BEARING) * GATE.radius, GATE.foot, CLIFF.z + Math.cos(GATE_BEARING) * GATE.radius)
}

/**
 * The sluice gate's posts, sill and lintel on the cliff's top, and the shrine's ledge, pillars and lintel at its foot (#1416), in world
 * space. Static, so they join the temple's stone mesh; `SluiceShrine` draws the parts that move or glow.
 */
export function sluiceStoneGeometry(): THREE.BufferGeometry {
  return mergePainted([
    mergePainted([
      paintedBox(STONE_DARK, [0, 5, 0], [GATE.width + 44, 10, 34]),
      paintedBox(STONE, [-(GATE.width / 2 + 9), GATE.postHeight / 2, 0], [18, GATE.postHeight, 24]),
      paintedBox(STONE, [GATE.width / 2 + 9, GATE.postHeight / 2, 0], [18, GATE.postHeight, 24]),
      paintedBox(STONE, [0, GATE.postHeight + 8, 0], [GATE.width + 56, 16, 30]),
      paintedBox(STONE_DARK, [0, GATE.postHeight + 23, 0], [44, 14, 22]),
      paintedBox(MOSS, [0, GATE.postHeight + 17.5, 0], [GATE.width + 60, 3, 32]),
    ]).applyMatrix4(pose(sluiceGateFoot().toArray(), [0, GATE_BEARING, 0])),
    mergePainted([
      paintedBox(STONE_DARK, [0, 4, 9], [2 * SHRINE.halfWidth + 30, 8, 26]),
      paintedBox(STONE, [-(SHRINE.halfWidth + 7), SHRINE.height / 2, 6], [14, SHRINE.height, 12]),
      paintedBox(STONE, [SHRINE.halfWidth + 7, SHRINE.height / 2, 6], [14, SHRINE.height, 12]),
      paintedBox(STONE, [0, SHRINE.height + 7, 6], [2 * SHRINE.halfWidth + 40, 14, 18]),
      paintedBox('#b8892a', [0, SHRINE.height + 2, 15], [2 * SHRINE.halfWidth + 16, 4, 2]),
    ]).applyMatrix4(pose(vec(SHRINE_FRAME).toArray(), [0, SHRINE_BEARING, 0])),
  ])
}
