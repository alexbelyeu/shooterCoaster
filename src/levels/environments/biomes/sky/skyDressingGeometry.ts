import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergePainted, painted, paintedAt, pose, sunShaded, type Paint } from '@/levels/environments/shared/paintedParts'
import { ISLAND_COLORS } from './config'
import { airshipGeometry } from './skyGeometry'
import { PROP, type Prop, type PropKind, type Rope, type SkyDressing } from './skyDressing'

// Sky Harbour's island dressing (#1754): each prop kind built once per colourway at scale 1, copied to every place
// `skyDressing.ts` gives it and merged with the rigging into one vertex-coloured mesh (one draw). Callers dispose.

type Vec3 = [number, number, number]

/** A box of one colour with its foot (not its middle) at `at`. */
const box = (w: number, h: number, d: number, color: Paint, at: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0]) =>
  paintedAt(new THREE.BoxGeometry(w, h, d), color, pose([at[0], at[1] + h / 2, at[2]], rot))

/** A gable roof `w` across and `len` along z, rising `rise` from its eaves at y 0, overhanging `over`. */
function gable(w: number, rise: number, len: number, over: number, color: string, y: number): THREE.BufferGeometry {
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2 - over, 0), new THREE.Vector2(w / 2 + over, 0), new THREE.Vector2(0, rise)])
  const g = new THREE.ExtrudeGeometry(shape, { depth: len + over * 2, bevelEnabled: false }).translate(0, y, -len / 2 - over)
  return painted(g, color)
}

/** A four-sided hipped roof over `w` × `d`, rising `rise` from y. */
const hip = (w: number, d: number, rise: number, color: string, y: number) =>
  paintedAt(new THREE.ConeGeometry(1, rise, 4).rotateY(Math.PI / 4), color, pose([0, y + rise / 2, 0], [0, 0, 0], [w / Math.SQRT2, 1, d / Math.SQRT2]))

const cylinder = (rTop: number, rBottom: number, h: number, sides: number, color: THREE.ColorRepresentation, at: Vec3, open = false) =>
  painted(new THREE.CylinderGeometry(rTop, rBottom, h, sides, 1, open), color, [at[0], at[1] + h / 2, at[2]])

const WOOD = '#6b4a2e'
const DARK_WOOD = '#4e3a2a'
const IRON = '#3b3640'
const GLASS = '#3d5a6e'

function cottage(wall: string, roof: string): THREE.BufferGeometry[] {
  return [
    box(22, 16, 30, wall),
    gable(22, 12, 30, 2.5, roof, 16),
    box(4, 12, 4, '#8a7c70', [6, 18, 8]),
    box(1, 10, 6, '#5a4230', [11.2, 0, 0]),
    box(1, 5, 5, GLASS, [11.2, 6, -9]),
    box(1, 5, 5, GLASS, [11.2, 6, 9]),
  ]
}

function warehouse(wall: string, roof: string): THREE.BufferGeometry[] {
  return [
    box(40, 28, 80, wall),
    gable(40, 10, 80, 2, roof, 28),
    box(1, 20, 16, '#3b2f28', [20.2, 0, -20]),
    box(1, 20, 16, '#3b2f28', [20.2, 0, 20]),
    // A hoist beam over the doors
    box(8, 2, 2, DARK_WOOD, [23, 24, 0]),
  ]
}

/** Two storeys of cream stone under a green hipped roof, a clock tower with a cupola, a columned porch. */
function customs(): THREE.BufferGeometry[] {
  const stone = '#efe4cc'
  const trim = '#d8c9a8'
  const roof = '#2f7d78'
  return [
    box(46, 34, 64, stone),
    box(50, 3, 68, trim, [0, 33, 0]),
    hip(50, 68, 18, roof, 36),
    box(20, 56, 20, stone, [0, 30, -22]),
    box(24, 3, 24, trim, [0, 86, -22]),
    paintedAt(new THREE.ConeGeometry(1, 16, 4).rotateY(Math.PI / 4), roof, pose([0, 97, -22], [0, 0, 0], [17, 1, 17])),
    paintedAt(new THREE.IcosahedronGeometry(3, 0), '#e8b84a', pose([0, 107, -22])),
    painted(new THREE.CylinderGeometry(6, 6, 1, 12).rotateZ(Math.PI / 2), '#fff8e6', [10.4, 74, -22]),
    box(10, 2, 40, trim, [28, 0, 0]),
    ...[-15, -5, 5, 15].map((z) => cylinder(1.6, 1.6, 24, 6, '#fbf6ea', [29, 2, z], true)),
    box(10, 3, 42, trim, [28, 26, 0]),
    box(1, 14, 8, '#5a4230', [23.2, 0, 0]),
    ...[-24, -12, 12, 24].flatMap((z) => [box(1, 7, 5, GLASS, [23.2, 8, z]), box(1, 7, 5, GLASS, [23.2, 22, z])]),
  ]
}

function tree(leaf: string): THREE.BufferGeometry[] {
  return [
    cylinder(1.6, 2.2, 16, 5, WOOD, [0, 0, 0], true),
    paintedAt(new THREE.IcosahedronGeometry(12, 0), leaf, pose([0, 22, 0], [0.3, 0, 0.2], [1, 0.85, 1])),
  ]
}

function pine(leaf: string): THREE.BufferGeometry[] {
  return [
    cylinder(1.2, 1.6, 8, 5, WOOD, [0, 0, 0], true),
    painted(new THREE.ConeGeometry(10, 20, 6), leaf, [0, 16, 0]),
    painted(new THREE.ConeGeometry(7, 16, 6), leaf, [0, 26, 0]),
  ]
}

function lamp(): THREE.BufferGeometry[] {
  return [
    cylinder(0.6, 0.9, PROP.lamp - 2, 5, '#2c2a30', [0, 0, 0], true),
    box(3, 4, 3, '#ffd98a', [0, PROP.lamp - 4, 0]),
    painted(new THREE.ConeGeometry(2.6, 2.5, 4), '#2c2a30', [0, PROP.lamp + 1.2, 0]),
  ]
}

function crates(wood: string): THREE.BufferGeometry[] {
  return [
    box(9, 9, 9, wood),
    box(8, 8, 8, '#7d5735', [9, 0, 3], [0, 0.4, 0]),
    box(7, 7, 7, wood, [2, 9, 1], [0, 0.7, 0]),
  ]
}

/** A dock: its origin at the island's rim, its deck from `back` inside it to `out` past it along +z, pilings hanging off the edge. */
function dock(): THREE.BufferGeometry[] {
  const { deck, back, out } = PROP.dock
  const len = back + out
  const mid = (out - back) / 2
  const parts = [
    box(16, 1.4, len, '#93693f', [0, deck - 1.4, mid]),
    box(16, deck - 1.4, 4, DARK_WOOD, [0, 0, -back + 2]),
    ...[-1, 1].map((s) => box(0.6, 0.6, out, '#7d5735', [s * 7.6, deck + 4, out / 2])),
    ...[-1, 1].map((s) => cylinder(1.2, 1.4, 3, 6, IRON, [s * 5.5, deck, out - 4])),
  ]
  for (const z of [24, 46, out - 2]) {
    for (const s of [-1, 1]) {
      parts.push(cylinder(1.1, 1.1, 36, 5, DARK_WOOD, [s * 7, deck - 36, z], true))
      parts.push(box(0.6, 5, 0.6, '#7d5735', [s * 7.6, deck, z]))
    }
  }
  return parts
}

/** A crane at the rim, its jib out over the edge along +z with a crate on its hook. */
function crane(): THREE.BufferGeometry[] {
  const pitch = (15 * Math.PI) / 180
  const jib = 48
  const tip: Vec3 = [0, 46 + Math.sin(pitch) * jib, Math.cos(pitch) * jib]
  return [
    box(10, 4, 10, '#5a525e'),
    cylinder(2, 2.6, 40, 6, IRON, [0, 4, 0], true),
    box(8, 7, 8, '#c8352e', [0, 38, 0]),
    paintedAt(new THREE.BoxGeometry(2.4, 2.4, jib), IRON, pose([0, 46 + Math.sin(pitch) * jib / 2, tip[2] / 2], [-pitch, 0, 0])),
    box(6, 6, 8, '#5a525e', [0, 42, -8]),
    cylinder(0.4, 0.4, 26, 3, '#3b2f28', [tip[0], tip[1] - 26, tip[2]], true),
    box(7, 7, 7, '#a87c4f', [tip[0], tip[1] - 33, tip[2]]),
  ]
}

/** A mast with a yard across it (along x) and a red flag at its head. */
function mast(): THREE.BufferGeometry[] {
  const h = PROP.mast
  return [
    cylinder(0.9, 1.5, h, 5, WOOD, [0, 0, 0], true),
    box(30, 1.2, 1.2, WOOD, [0, h * 0.8, 0]),
    box(2.4, 2.4, 2.4, IRON, [0, h - 1, 0]),
    box(14, 7, 0.4, '#c8352e', [7.5, h - 8, 0]),
  ]
}

/** A turf-topped prism of stone in bands, unit radius, its top at y 0, 1 deep (scaled to its terrace). */
function terrace(): THREE.BufferGeometry[] {
  const turf = ISLAND_COLORS.turf
  const band = (_x: number, y: number) => (y > -0.01 ? turf : Math.floor(-y * 3) % 2 ? '#9a7f6e' : ISLAND_COLORS.stone)
  return [paintedAt(new THREE.CylinderGeometry(1, 1.04, 1, 9, 1).translate(0, -0.5, 0), band, pose([0, 0, 0]))]
}

/** A crag of rough stone, mossy on top, unit radius at its foot, its top at y 0, 1 deep. */
function crag(stone: THREE.ColorRepresentation): THREE.BufferGeometry[] {
  return [paintedAt(new THREE.CylinderGeometry(0.55, 1, 1, 6, 2).translate(0, -0.5, 0), (_x, y) => (y > -0.01 ? '#7a9a4a' : stone), pose([0, 0, 0]))]
}

/** A pond in a stone basin, unit radius, its water at y 0. */
function pond(): THREE.BufferGeometry[] {
  return [paintedAt(new THREE.CylinderGeometry(1, 1.06, 1, 18, 1).translate(0, -0.5, 0), (_x, y) => (y > -0.01 ? '#5fa8c8' : '#a8977f'), pose([0, 0, 0]))]
}

/** A root (or vine) hanging 1 down from its top at the origin. */
const root = (color: string) => [painted(new THREE.ConeGeometry(0.04, 1, 4, 1, true).rotateX(Math.PI).translate(0, -0.5, 0), color)]

/** Each kind's colourways, built once (a prop's `variant` picks one, wrapping). */
function templates(): Record<PropKind, THREE.BufferGeometry[]> {
  const one = (parts: THREE.BufferGeometry[]) => mergePainted(parts)
  return {
    cottage: [['#f2e6cf', '#c8352e'], ['#e8c9a0', '#3d6e8f'], ['#d7e3e8', '#7a4e33']].map(([w, r]) => one(cottage(w, r))),
    warehouse: [['#a8573f', '#5a525e'], ['#8b6b4a', '#8a4b33']].map(([w, r]) => one(warehouse(w, r))),
    customs: [one(customs())],
    tree: ['#4f8a3a', '#6aa84f', '#e39bb0'].map((c) => one(tree(c))),
    pine: ['#2f6b3f', '#3e7d4a'].map((c) => one(pine(c))),
    lamp: [one(lamp())],
    crates: ['#a87c4f', '#8f6a40'].map((c) => one(crates(c))),
    dock: [one(dock())],
    crane: [one(crane())],
    mast: [one(mast())],
    airship: [airshipGeometry(true)],
    terrace: [one(terrace())],
    crag: [ISLAND_COLORS.stone, '#9c8070'].map((c) => one(crag(c))),
    pond: [one(pond())],
    root: ['#5a4230', '#4f8a3a'].map((c) => one(root(c))),
  }
}

/** Kinds sized by radius and height (x and z by `scale`, y by their height), not uniformly. */
const STRETCHED: Partial<Record<PropKind, number>> = { terrace: 3, crag: 4, pond: 1 }

const UP = new THREE.Vector3(0, 1, 0)

function propMatrix(p: Prop, out: THREE.Matrix4): THREE.Matrix4 {
  const sink = STRETCHED[p.kind]
  if (sink !== undefined) {
    // Its top at its height, its foot `sink` into the ground under it
    return pose([p.x, p.y + p.height, p.z], [0, p.yaw, 0], [p.scale, p.height + sink, p.scale], out)
  }
  if (p.kind === 'root') return pose([p.x, p.y, p.z], [0, p.yaw, 0], [p.height, p.height, p.height], out)
  return pose([p.x, p.y, p.z], [0, p.yaw, 0], [p.scale, p.scale, p.scale], out)
}

const PENNANTS = ['#c8352e', '#f2b33d', '#f6f1e6', '#3d6e8f']

/** A rope as three straight runs along its sag, bunting hung off it every 9 units when it has pennants. */
function ropeParts(r: Rope): THREE.BufferGeometry[] {
  const a = new THREE.Vector3(...r.a)
  const b = new THREE.Vector3(...r.b)
  const point = (t: number) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - 4 * r.sag * t * (1 - t))
  const parts: THREE.BufferGeometry[] = []
  const runs = 3
  for (let k = 0; k < runs; k++) {
    const p = point(k / runs)
    const q = point((k + 1) / runs)
    const dir = q.clone().sub(p)
    const g = new THREE.CylinderGeometry(0.5, 0.5, dir.length(), 3, 1, true)
    const m = new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()), new THREE.Vector3(1, 1, 1))
    parts.push(paintedAt(g, '#3b2f28', m))
  }
  if (r.pennants) {
    const n = Math.floor(a.distanceTo(b) / 9)
    for (let k = 1; k < n; k++) {
      const p = point(k / n)
      parts.push(painted(new THREE.ConeGeometry(2.2, 5, 3), PENNANTS[k % PENNANTS.length], [p.x, p.y - 2.5, p.z], [Math.PI, 0, 0]))
    }
  }
  return parts
}

/** Every prop and rope of the dressing in world space, one geometry. */
export function skyDressingGeometry({ props, ropes }: SkyDressing): THREE.BufferGeometry {
  const kinds = templates()
  const m = new THREE.Matrix4()
  const parts = props.map((p) => {
    const set = kinds[p.kind]
    return set[p.variant % set.length].clone().applyMatrix4(propMatrix(p, m))
  })
  for (const r of ropes) parts.push(...ropeParts(r))
  for (const set of Object.values(kinds)) for (const g of set) g.dispose()
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  merged.computeBoundingSphere()
  return sunShaded(merged)
}
