import * as THREE from 'three'
import { mergePainted, painted, pose, type Paint } from '@/levels/environments/shared/paintedParts'
import { BAY_LENGTH, FACE_BAYS, FALLEN_BAYS, type Bay } from './cloister'
import { CLOISTER } from './config'
import { MOSS, STONE, STONE_DARK } from './jungleProps'

// The Guardian's cloister (`cloister.ts`, #2951), each part in its bay's frame: x along the rails, y over them, z to their right.

/** Stone the light doesn't reach, and what is cut deep into it. */
const SHADED = '#77735a'
const CUT = '#14130e'
const TOOTH = '#b8b394'
const EYE = '#ffc83a'
const EYE_HOT = '#fff0a8'

const { half, roof } = CLOISTER
const WALL_DEPTH = 12
/** A bay's length out at its wall, on the outside of the bend, with a lap over the next. */
const WALL_LENGTH = BAY_LENGTH * 1.24
const COURSE = 16


interface Face {
  width: number
  /** Its middle on its wall, facing out of it. */
  at: THREE.Matrix4
}

/** A box from `y0` up to `y1`. */
const slab = (color: Paint, x: number, z: number, y0: number, y1: number, w: number, d: number) =>
  painted(new THREE.BoxGeometry(w, y1 - y0, d), color, [x, (y0 + y1) / 2, z])

/** Masonry in courses, mossed at its top. */
function masonry(x: number, z: number, y0: number, y1: number, w: number, d: number, [light, dark]: readonly [string, string]): THREE.BufferGeometry {
  const h = y1 - y0
  const paint: Paint = (_x, y) => (y > h / 2 - 1 ? MOSS : Math.floor((y + h / 2) / COURSE) % 2 ? light : dark)
  return painted(new THREE.BoxGeometry(w, h, d, 1, Math.ceil(h / COURSE), 1), paint, [x, (y0 + y1) / 2, z])
}

/** The Guardian's face as his own temple carved it, unit wide, out of a wall's +z: brow, sockets, nose, and (`jaw`) his teeth over the dark of his mouth. */
function carving(jaw: boolean): THREE.BufferGeometry[] {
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
const eyePair = () => [-1, 1].flatMap((side) => ([[EYE, 0.21, 0.04], [EYE_HOT, 0.1, 0.05]] as const).map(([color, size, z]) => painted(new THREE.PlaneGeometry(size, size), color, [side * 0.27, 0.07, z])))

const frame = ({ x, y, z, yaw }: Bay) => pose([x, y, z], [0, yaw, 0])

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
  const lit = [STONE, STONE_DARK] as const
  const shaded = [STONE, SHADED] as const
  const jamb = 30
  const head = 2 * (half + jamb)
  const parts = [
    // His head: a jamb either side, his face over the doorway, a stepped crown
    masonry(0, -(half + jamb / 2), gate.wallFoot, 54, 2 * WALL_DEPTH, jamb, lit),
    masonry(0, half + jamb / 2, gate.columnFoot, 54, 2 * WALL_DEPTH, jamb, lit),
    masonry(0, 0, 50, 108, 2 * WALL_DEPTH, head, lit),
    masonry(0, 0, 108, 126, 1.6 * WALL_DEPTH, head * 0.7, lit),
  ].map((g) => g.applyMatrix4(frame(gate)))
  bays.forEach((bay, k) => {
    const fallen = FALLEN_BAYS.includes(k)
    const own = [
      masonry(0, -(half + WALL_DEPTH / 2), bay.wallFoot, roof - (fallen ? 14 : 0), WALL_LENGTH, WALL_DEPTH, shaded),
      slab(STONE_DARK, 0, half + 6, bay.columnFoot, roof, 11, 11),
      slab(STONE, 0, half + 6, roof - 8, roof, 19, 17),
    ]
    // The roof's slab, dark underneath; where it fell in, only the beam over the columns
    if (fallen) own.push(slab(STONE_DARK, 0, half + 6, roof, roof + 9, BAY_LENGTH, 14))
    else own.push(slab((_x, y) => (y > 3 ? MOSS : y < -3 ? SHADED : STONE_DARK), 0, -1, roof, roof + 9, WALL_LENGTH, 2 * half + 28))
    parts.push(...own.map((g) => g.applyMatrix4(frame(bay))))
  })
  const [gateFace, ...wallFaces] = faces(gate, bays)
  return mergePainted([...parts, ...placed(carving(false), gateFace), ...wallFaces.flatMap((face) => placed(carving(true), face))])
}

/** Vertices of one pair of his eyes. */
export const EYE_PAIR_VERTICES = 24

/** His eyes, unlit and in the order the car meets them (`eyesLit`): the first `EYE_PAIR_VERTICES` a pair are drawn. */
export function cloisterEyes(gate: Bay, bays: readonly Bay[]): THREE.BufferGeometry {
  return mergePainted(faces(gate, bays).flatMap((face) => placed(eyePair(), face)))
}
