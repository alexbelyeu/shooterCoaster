import * as THREE from 'three'
import { mergePainted, painted, pose, type Paint } from '@/levels/environments/shared/paintedParts'
import { BAY_LENGTH, FACE_BAYS, FALLEN_BAYS, type Bay } from './cloister'
import { CLOISTER } from './config'
import { MOSS, STONE, STONE_DARK } from './jungleProps'

// The Guardian's cloister (`cloister.ts`, #2951), each part in its bay's frame: x along the rails, y over them, z to their right.

/** What is cut deep into the stone. */
export const CUT = '#14130e'
/** His teeth, and the temple's trim: its cornices, its balustrades and its glyphs' frames. */
export const TOOTH = '#b8b394'
const EYE = '#ffc83a'
const EYE_HOT = '#fff0a8'

const half = CLOISTER.half
const roof = CLOISTER.roof
const WALL_DEPTH = 12
/** A bay's length out at its wall, on the outside of the bend, with a lap over the next. */
const WALL_LENGTH = BAY_LENGTH * 1.24

interface Face {
  width: number
  /** Its middle on its wall, facing out of it. */
  at: THREE.Matrix4
}

/** A box from `y0` up to `y1`. */
export const slab = (color: Paint, x: number, z: number, y0: number, y1: number, w: number, d: number) =>
  painted(new THREE.BoxGeometry(w, y1 - y0, d), color, [x, (y0 + y1) / 2, z])

/** The temple's masonry; `templeStone.ts` paints its blocks by its red. */
const MASONRY = '#a8987a'

/** A box of masonry from `y0` up to `y1`, moss on its top; `x` and `z` its middle. */
export const block = (x: number, z: number, y0: number, y1: number, w: number, d: number) =>
  slab((_x, y) => (y > (y1 - y0) / 2 - 0.5 ? MOSS : MASONRY), x, z, y0, y1, w, d)

/** The Guardian's face as his own temple carved it, unit wide, out of a wall's +z: brow, sockets, nose, and (`jaw`) his teeth over the dark of his mouth. */
export function carving(jaw: boolean): THREE.BufferGeometry[] {
  const box = (color: string, x: number, y: number, w: number, h: number, d: number) => painted(new THREE.BoxGeometry(w, h, 2 * d), color, [x, y, 0])
  return [
    box(STONE, 0, 0.27, 0.96, 0.13, 0.2),
    ...[-1, 1].map((side) => box(CUT, side * 0.27, 0.07, 0.32, 0.27, 0.02)),
    box(STONE_DARK, 0, 0.02, 0.17, 0.38, 0.17),
    ...(jaw ? [box(CUT, 0, -0.3, 0.78, 0.2, 0.02), box(STONE_DARK, 0, -0.44, 0.86, 0.09, 0.14)] : []),
    ...[-2, -1, 0, 1, 2].map((k) => box(TOOTH, k * 0.15, -0.26, 0.09, 0.12, 0.1)),
  ]
}

/** His pair of eyes in the same frame: a square glyph and its hot middle, as his own are. */
export const eyePair = () => [-1, 1].flatMap((side) => ([[EYE, 0.21, 0.04], [EYE_HOT, 0.1, 0.05]] as const).map(([color, size, z]) => painted(new THREE.PlaneGeometry(size, size), color, [side * 0.27, 0.07, z])))

const frame = ({ x, y, z, yaw }: Bay) => pose([x, y, z], [0, yaw, 0])

/** His face again, down out of each roof over the rails, its brow to the oncoming car (#3239). */
const ceilingFaces = (bays: readonly Bay[]): Face[] =>
  bays.filter((_, k) => !FALLEN_BAYS.includes(k)).map((bay) => ({ width: 48, at: frame(bay).multiply(pose([0, roof, 0], [Math.PI / 2, 0, Math.PI / 2])) }))

/** The gate's face, out of its lintel at the oncoming car, then each face bay's, out of the wall across the rails. */
function faces(gate: Bay, bays: readonly Bay[]): Face[] {
  return [
    { width: 88, at: frame(gate).multiply(pose([-WALL_DEPTH, 76, 0], [0, -Math.PI / 2, 0])) },
    ...FACE_BAYS.map((k) => ({ width: 40, at: frame(bays[k]).multiply(pose([0, 25, -half])) })),
  ]
}

const placed = (parts: THREE.BufferGeometry[], { width, at }: Face) => {
  const m = at.clone().multiply(new THREE.Matrix4().makeScale(width, width, width))
  return parts.map((g) => g.applyMatrix4(m))
}

/** Its stone. */
export function cloisterGeometry(gate: Bay, bays: readonly Bay[]): THREE.BufferGeometry {
  const jamb = 30
  const head = 2 * (half + jamb)
  const parts = [
    // His head: a jamb either side, his face over the doorway, a stepped crown
    block(0, -(half + jamb / 2), gate.wallFoot, 54, 2 * WALL_DEPTH, jamb),
    block(0, half + jamb / 2, gate.columnFoot, 54, 2 * WALL_DEPTH, jamb),
    block(0, 0, 50, 108, 2 * WALL_DEPTH, head),
    block(0, 0, 108, 126, 1.6 * WALL_DEPTH, head * 0.7),
  ].map((g) => g.applyMatrix4(frame(gate)))
  bays.forEach((bay, k) => {
    const fallen = FALLEN_BAYS.includes(k)
    const own = [
      block(0, -(half + WALL_DEPTH / 2), bay.wallFoot, roof - (fallen ? 14 : 0), WALL_LENGTH, WALL_DEPTH),
      slab(STONE_DARK, 0, half + 6, bay.columnFoot, roof, 11, 11),
      slab(STONE, 0, half + 6, roof - 8, roof, 19, 17),
    ]
    // The roof's slab; where it fell in, only the beam over the columns
    if (fallen) own.push(slab(STONE_DARK, 0, half + 6, roof, roof + 9, BAY_LENGTH, 14))
    else own.push(block(0, -1, roof, roof + 9, WALL_LENGTH, 2 * half + 28))
    parts.push(...own.map((g) => g.applyMatrix4(frame(bay))))
  })
  const [gateFace, ...wallFaces] = faces(gate, bays)
  return mergePainted([...parts, ...placed(carving(false), gateFace), ...[...wallFaces, ...ceilingFaces(bays)].flatMap((face) => placed(carving(true), face))])
}

/** Vertices of one pair of his eyes. */
export const EYE_PAIR_VERTICES = 24

/** His eyes, unlit and in the order the car meets them (`eyesLit`): the first `EYE_PAIR_VERTICES` a pair are drawn. */
export function cloisterEyes(gate: Bay, bays: readonly Bay[]): THREE.BufferGeometry {
  return mergePainted(faces(gate, bays).flatMap((face) => placed(eyePair(), face)))
}
