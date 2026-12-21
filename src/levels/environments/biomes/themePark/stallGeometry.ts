import * as THREE from 'three'
import { mergePainted, painted, paintedPolygon } from '../../shared/paintedParts'
import { SIGN_HEIGHT, SIGN_WIDTH, SIGN_Y, SIGN_Z, STALL_DEPTH, STALL_WIDTH } from './parkSpec'

/**
 * Origin on the ground at the footprint centre, serving side towards +z. `neutral`
 * is vertex-coloured; `accent` is white and takes each stall's instance colour.
 */
export interface StallGeometry {
  neutral: THREE.BufferGeometry
  accent: THREE.BufferGeometry
}

/** Walls continue below ground so stalls on gentle slopes don't float. */
const SKIRT = 6
const W = STALL_WIDTH
const D = STALL_DEPTH
const CANVAS = new THREE.Color('#f5e6c8')
const WOOD = new THREE.Color('#8b5a2b')
const DARK = new THREE.Color('#3b2618')
const WHITE = new THREE.Color('#ffffff')
const GILT = new THREE.Color('#e9b53d')
const STRIPES = 6
/** How far wall stripes stand off their wall, against z-fighting. */
const PROUD = 0.08

/** Box from y0 to y1, centred on (x, z). */
function box(w: number, y0: number, y1: number, d: number, color: THREE.Color, x = 0, z = 0) {
  return painted(new THREE.BoxGeometry(w, y1 - y0, d), color, [x, (y0 + y1) / 2, z])
}

// Flat pieces are single-sided; the stall materials are double-sided.
const tri = (a: number[], b: number[], c: number[], color: THREE.Color) => paintedPolygon([...a, ...b, ...c], color)
const quad = (a: number[], b: number[], c: number[], d: number[], color: THREE.Color) =>
  paintedPolygon([...a, ...b, ...c, ...a, ...c, ...d], color)

/** Roof slope from edge (y0, z0) to edge (y1, z1) in stripes alternating accent / white. */
function stripedSlope(
  y0: number, z0: number, y1: number, z1: number, width: number,
  accent: THREE.BufferGeometry[], neutral: THREE.BufferGeometry[],
) {
  for (let k = 0; k < STRIPES; k++) {
    const xa = -width / 2 + (width * k) / STRIPES
    const xb = xa + width / STRIPES
    const q = quad([xa, y0, z0], [xa, y1, z1], [xb, y1, z1], [xb, y0, z0], WHITE)
    ;(k % 2 === 0 ? accent : neutral).push(q)
  }
}

/**
 * Canvas striped in the stall's colour down its back and side walls (#2208), from y0 to y1, for a body whose back wall
 * is at z = back and side walls at x = ±halfW reaching to z = front: a stall seen from behind is still a fair booth, not
 * a plain cream box. Single quads, standing PROUD off the walls.
 */
function stripedWalls(halfW: number, back: number, front: number, y0: number, y1: number, accent: THREE.BufferGeometry[]) {
  const bz = back - PROUD
  for (let k = 0; k < STRIPES; k += 2) {
    const xa = -halfW + (2 * halfW * (k + 0.5)) / STRIPES
    const xb = xa + (2 * halfW) / STRIPES
    accent.push(quad([xa, y0, bz], [xb, y0, bz], [xb, y1, bz], [xa, y1, bz], WHITE))
  }
  for (const s of [-1, 1]) {
    const x = s * (halfW + PROUD)
    for (let k = 0; k < 4; k += 2) {
      const za = back + ((front - back) * (k + 0.5)) / 4
      const zb = za + (front - back) / 4
      accent.push(quad([x, y0, za], [x, y0, zb], [x, y1, zb], [x, y1, za], WHITE))
    }
  }
}

/** Wooden corner posts and a rail along the top of a body's back wall (#2208): the booth's frame. */
function framing(halfW: number, back: number, front: number, top: number): THREE.BufferGeometry[] {
  const posts = [-1, 1].flatMap((s) => [back, front].map((z) => box(1, -SKIRT, top, 1, WOOD, s * halfW, z)))
  return [...posts, box(2 * halfW + 1, top - 1, top, 1, WOOD, 0, back)]
}

/** Gable-roofed booth with a striped canvas roof and a serving hatch. */
function stripedRoofStall(): StallGeometry {
  const neutral = [
    box(W - 2, -SKIRT, 13, D - 2, CANVAS),
    box(W - 7, 5, 11, 0.6, DARK, 0, (D - 2) / 2),
    box(W - 5, 5, 6, 3.5, WOOD, 0, (D - 2) / 2 + 1.5),
    ...framing((W - 2) / 2, -(D - 2) / 2, (D - 2) / 2, 13),
  ]
  const accent: THREE.BufferGeometry[] = []
  stripedWalls((W - 2) / 2, -(D - 2) / 2, (D - 2) / 2, 0, 12, accent)
  const rw = W + 2
  stripedSlope(12, D / 2 + 3, 21, 0, rw, accent, neutral)
  stripedSlope(12, -D / 2 - 1.5, 21, 0, rw, accent, neutral)
  for (const x of [-rw / 2, rw / 2]) {
    neutral.push(tri([x, 12, D / 2 + 3], [x, 21, 0], [x, 12, -D / 2 - 1.5], CANVAS))
  }
  accent.push(painted(new THREE.ConeGeometry(1.4, 5, 4), WHITE, [0, 23, 0]))
  return { neutral: mergePainted(neutral), accent: mergePainted(accent) }
}

/** Open-fronted counter booth: painted counter, striped awning, scalloped valance. */
function counterStall(): StallGeometry {
  const neutral = [
    box(W - 2, -SKIRT, 18, 2, CANVAS, 0, -D / 2 + 1),
    box(1.5, -SKIRT, 18, D - 2, CANVAS, -(W / 2 - 1.75), 0),
    box(1.5, -SKIRT, 18, D - 2, CANVAS, W / 2 - 1.75, 0),
    box(W, 9, 10, 5, WOOD, 0, D / 2 - 3),
    ...framing(W / 2 - 1, -D / 2, D / 2 - 1, 15),
  ]
  const accent = [box(W - 4, -SKIRT, 9, 4, WHITE, 0, D / 2 - 3)]
  stripedWalls(W / 2 - 1, -D / 2, D / 2 - 1, 0, 14, accent)
  const front = D / 2 + 4
  stripedSlope(15, front, 19, -D / 2, W + 2, accent, neutral)
  // Valance
  const n = 8
  for (let k = 0; k < n; k++) {
    const xa = -(W + 2) / 2 + ((W + 2) * k) / n
    const xb = xa + (W + 2) / n
    const flap = tri([xa, 15, front], [xb, 15, front], [(xa + xb) / 2, 12, front], WHITE)
    ;(k % 2 === 0 ? accent : neutral).push(flap)
  }
  return { neutral: mergePainted(neutral), accent: mergePainted(accent) }
}

/**
 * Kiosk with a framed sign board; its marquee bulbs come from the layout. Behind the board a striped roof slopes down to
 * the back wall, and the board is painted on its back too, in a gilt frame (#2208): the rider passes many from behind.
 */
function signStall(): StallGeometry {
  const signBottom = SIGN_Y - SIGN_HEIGHT / 2 - 1
  const ridge = SIGN_Z - 1.5
  const neutral = [
    box(W - 2, -SKIRT, 15, D - 2, CANVAS),
    box(W - 7, 5, 11, 0.6, DARK, 0, (D - 2) / 2),
    box(W - 5, 5, 6, 3.5, WOOD, 0, (D - 2) / 2 + 1.5),
    box(SIGN_WIDTH + 2, signBottom, SIGN_Y + SIGN_HEIGHT / 2 + 1, 0.8, GILT, 0, SIGN_Z - 0.6),
    box(1, 16.5, signBottom, 1, WOOD, -SIGN_WIDTH / 3, SIGN_Z - 1),
    box(1, 16.5, signBottom, 1, WOOD, SIGN_WIDTH / 3, SIGN_Z - 1),
    ...framing((W - 2) / 2, -(D - 2) / 2, (D - 2) / 2, 15),
  ]
  const accent = [
    box(W, 15, 16.5, D + 2, WHITE),
    box(SIGN_WIDTH, SIGN_Y - SIGN_HEIGHT / 2, SIGN_Y + SIGN_HEIGHT / 2, 1, WHITE, 0, SIGN_Z),
    box(SIGN_WIDTH - 2, SIGN_Y - SIGN_HEIGHT / 2 + 0.5, SIGN_Y + SIGN_HEIGHT / 2 - 0.5, 0.4, WHITE, 0, SIGN_Z - 1.2),
  ]
  stripedWalls((W - 2) / 2, -(D - 2) / 2, (D - 2) / 2, 0, 14, accent)
  const back = -D / 2 - 1.5
  stripedSlope(16.5, back, 19.5, ridge, W + 1, accent, neutral)
  for (const x of [-(W + 1) / 2, (W + 1) / 2]) neutral.push(tri([x, 16.5, back], [x, 19.5, ridge], [x, 16.5, ridge], CANVAS))
  return { neutral: mergePainted(neutral), accent: mergePainted(accent) }
}

/** The stalls' two materials: `neutral` for the vertex-coloured parts, `accent` for the instance-coloured ones. */
export function createStallMaterials() {
  return {
    neutral: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, specular: '#222222', shininess: 20 }),
    accent: new THREE.MeshPhongMaterial({ flatShading: true, side: THREE.DoubleSide, specular: '#333333', shininess: 30 }),
  }
}

/** Indexed by `Stall.variant`. */
export function buildStallGeometries(): StallGeometry[] {
  return [stripedRoofStall(), counterStall(), signStall()]
}
