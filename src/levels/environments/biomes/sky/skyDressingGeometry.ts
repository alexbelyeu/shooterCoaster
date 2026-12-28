import * as THREE from 'three'
import { mergePainted, painted, paintedPolygon, pose, strand, sunShaded, type Paint } from '@/levels/environments/shared/paintedParts'
import { ISLAND_COLORS } from './config'
import { airshipGeometry, cylinder } from './skyGeometry'
import { BAY_ROCKS, TURF_SINK } from './skyLayout'
import { PROP, QUAY_HALF, type Prop, type PropKind, type Rope, type SkyDressing } from './skyDressing'

// Sky Harbour's island dressing (#1754): each prop kind built once per colourway at scale 1, copied to every place
// `skyDressing.ts` gives it and merged with the rigging into one vertex-coloured mesh (one draw). Callers dispose.

type Vec3 = [number, number, number]

/** A box of one colour with its foot (not its middle) at `at`. */
const box = (w: number, h: number, d: number, color: Paint, at: Vec3 = [0, 0, 0], rot?: Vec3) =>
  painted(new THREE.BoxGeometry(w, h, d), color, [at[0], at[1] + h / 2, at[2]], rot)

/** A gable roof `w` across and `len` along z, rising `rise` from its eaves at y 0, overhanging `over`. */
function gable(w: number, rise: number, len: number, over: number, color: string, y: number): THREE.BufferGeometry {
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2 - over, 0), new THREE.Vector2(w / 2 + over, 0), new THREE.Vector2(0, rise)])
  const g = new THREE.ExtrudeGeometry(shape, { depth: len + over * 2, bevelEnabled: false }).translate(0, y, -len / 2 - over)
  return painted(g, color)
}

/** A four-sided hipped roof over `w` × `d`, rising `rise` from y, `z` along. */
const hip = (w: number, d: number, rise: number, color: string, y: number, z = 0) =>
  painted(new THREE.ConeGeometry(1, rise, 4).rotateY(Math.PI / 4), color, [0, y + rise / 2, z], [0, 0, 0], [w / Math.SQRT2, 1, d / Math.SQRT2])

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
    ...[-9, 9].map((z) => box(1, 5, 5, GLASS, [11.2, 6, z])),
  ]
}

function warehouse(wall: string, roof: string): THREE.BufferGeometry[] {
  return [
    box(40, 28, 80, wall),
    gable(40, 10, 80, 2, roof, 28),
    ...[-20, 20].map((z) => box(1, 20, 16, '#3b2f28', [20.2, 0, z])),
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
    hip(24, 24, 16, roof, 89, -22),
    painted(new THREE.IcosahedronGeometry(3, 0), '#e8b84a', [0, 107, -22]),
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
    painted(new THREE.IcosahedronGeometry(12, 0), leaf, [0, 22, 0], [0.3, 0, 0.2], [1, 0.85, 1]),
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

/** A cargo crate: a pale lid, a dark band round its middle. */
const crate = (size: number, wood: string, band: string, at: Vec3, turn = 0) =>
  painted(new THREE.BoxGeometry(size, size, size, 1, 3, 1), (_x, y) => (y > size * 0.49 ? '#e8c9a0' : Math.abs(y) < size * 0.1 ? band : wood), [at[0], at[1] + size / 2, at[2]], [0, turn, 0])

function crates(wood: string, band: string): THREE.BufferGeometry[] {
  return [
    crate(9, wood, band, [0, 0, 0]),
    crate(7, '#a87c4f', band, [1, 9, 1], 0.7),
    box(8, 8, 8, '#7d5735', [9, 0, 3], [0, 0.4, 0]),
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
    ...[-1, 1].flatMap((s) => [box(0.6, 0.6, out, '#7d5735', [s * 7.6, deck + 4, out / 2]), cylinder(1.2, 1.4, 3, 6, IRON, [s * 5.5, deck, out - 4])]),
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
    painted(new THREE.BoxGeometry(2.4, 2.4, jib), IRON, [0, 46 + Math.sin(pitch) * jib / 2, tip[2] / 2], [-pitch, 0, 0]),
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

/** A prism 1 deep, its top (radius `rTop`) at y 0 and painted `top`, its foot `rFoot` across, scaled to its terrace, crag or pond. */
const plinth = (rTop: number, rFoot: number, sides: number, rings: number, top: string | number, stone: (y: number) => THREE.ColorRepresentation) =>
  [painted(new THREE.CylinderGeometry(rTop, rFoot, 1, sides, rings).translate(0, -0.5, 0), (_x, y) => (y > -0.01 ? top : stone(y)))]

/** Turf on stone in bands. */
const terrace = () => plinth(1, 1.04, 9, 1, ISLAND_COLORS.turf, (y) => (Math.floor(-y * 3) % 2 ? '#9a7f6e' : ISLAND_COLORS.stone))
/** Rough stone, mossy on top. */
const crag = (stone: THREE.ColorRepresentation) => plinth(0.55, 1, 6, 2, '#7a9a4a', () => stone)
/** Water in a stone basin. */
const pond = () => plinth(1, 1.06, 18, 1, '#5fa8c8', () => '#a8977f')

/** A root (or vine) hanging 1 down from its top at the origin. */
const root = (color: string) => [painted(new THREE.ConeGeometry(0.04, 1, 4, 1, true).rotateX(Math.PI).translate(0, -0.5, 0), color)]

/** Each kind's colourways, built once (a prop's `variant` picks one, wrapping). */
function templates(): Record<PropKind, THREE.BufferGeometry[]> {
  return {
    cottage: [['#f2e6cf', '#c8352e'], ['#e8c9a0', '#3d6e8f'], ['#d7e3e8', '#7a4e33']].map(([w, r]) => mergePainted(cottage(w, r))),
    warehouse: [['#a8573f', '#5a525e'], ['#8b6b4a', '#8a4b33']].map(([w, r]) => mergePainted(warehouse(w, r))),
    customs: [mergePainted(customs())],
    tree: ['#4f8a3a', '#6aa84f', '#e39bb0'].map((c) => mergePainted(tree(c))),
    pine: ['#2f6b3f', '#3e7d4a'].map((c) => mergePainted(pine(c))),
    lamp: [mergePainted(lamp())],
    crates: [['#a87c4f', '#c8352e'], ['#93693f', '#3d6e8f']].map(([w, b]) => mergePainted(crates(w, b))),
    dock: [mergePainted(dock())],
    crane: [mergePainted(crane())],
    mast: [mergePainted(mast())],
    airship: [airshipGeometry(true)],
    terrace: [mergePainted(terrace())],
    crag: [ISLAND_COLORS.stone, '#9c8070'].map((c) => mergePainted(crag(c))),
    pond: [mergePainted(pond())],
    root: ['#5a4230', '#4f8a3a'].map((c) => mergePainted(root(c))),
  }
}

/** Kinds sized by radius and height (x and z by `scale`, y by their height), not uniformly. */
const STRETCHED: Partial<Record<PropKind, number>> = { terrace: 3, crag: 4, pond: 1 }

function propMatrix(p: Prop, out: THREE.Matrix4): THREE.Matrix4 {
  // A stretched one's top at its height, its foot `sink` into the ground under it
  const sink = STRETCHED[p.kind]
  const across = p.kind === 'root' ? p.height : p.scale
  return pose([p.x, sink ? p.y + p.height : p.y, p.z], [0, p.yaw, 0], [across, sink ? p.height + sink : across, across], out)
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
    parts.push(strand(point(k / runs), point((k + 1) / runs), 0.5, '#3b2f28', 3, 1))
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

/** The quay (#2908), its kerbs, and the loose rocks the ride's towers stand on in the bay. */
function quayParts(quay: SkyDressing['quay']): THREE.BufferGeometry[] {
  const at = (n: number, out: number, y: number): Vec3 => [quay[n].x - quay[n].tz * out, y, quay[n].z + quay[n].tx * out]
  const slab = (n: number, from: number, to: number, y: number, color: string) =>
    paintedPolygon([[n, from], [n, to], [n + 1, from], [n, to], [n + 1, to], [n + 1, from]].flatMap(([k, out]) => at(k, out, y)), color)
  const parts = BAY_ROCKS.map(([x, z]) => cylinder(30, 6, 90, 7, (_x, y) => (y > 44 ? ISLAND_COLORS.turf : ISLAND_COLORS.stone), [x, -TURF_SINK - 90, z]))
  for (let n = 0; n < quay.length - 1; n++) {
    parts.push(slab(n, -QUAY_HALF, QUAY_HALF, 2, n % 3 ? '#a87c4f' : '#93693f'))
    for (const side of [-QUAY_HALF, QUAY_HALF - 4]) parts.push(slab(n, side, side + 4, 3, '#e8c9a0'))
  }
  return parts
}

/** Every prop and rope of the dressing and the quay in world space, one geometry. */
export function skyDressingGeometry({ props, ropes, quay }: SkyDressing): THREE.BufferGeometry {
  const kinds = templates()
  const m = new THREE.Matrix4()
  const parts = props.map((p) => {
    const set = kinds[p.kind]
    return set[p.variant % set.length].clone().applyMatrix4(propMatrix(p, m))
  })
  for (const r of ropes) parts.push(...ropeParts(r))
  parts.push(...quayParts(quay))
  for (const set of Object.values(kinds)) for (const g of set) g.dispose()
  return sunShaded(mergePainted(parts))
}
