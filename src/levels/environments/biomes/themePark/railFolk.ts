import * as THREE from 'three'
import { mergePainted, painted, strand } from '../../shared/paintedParts'
import { HAIR, PLAIN } from './crowd'

// The visitors at level 1's rails, close enough to see their faces (#2998): painted peg dolls, 79 to 95 triangles each.

type Point = [number, number, number]

const TROUSERS = '#5c5c74'
const FAIR_HAIR = '#e0a050'
const INK = '#2a1a1a'
const MOUTH = '#a03038'
/** Heads tip back this far: they look up at the car. */
const TILT = -0.3

/** A tapered six-sided ring from `y0` (radius `r0`) up to `y1` (radius `r1`), deeper across than through. */
const ring = (y0: number, r0: number, y1: number, r1: number, color: string) =>
  painted(new THREE.CylinderGeometry(r1, r0, y1 - y0, 6, 1, true), color, [0, (y0 + y1) / 2, 0], undefined, [1, 1, 0.75])

/** What the shirt colours: the body, its trousers darker, and `more`. */
const body = (...more: THREE.BufferGeometry[]) =>
  mergePainted([ring(0, 0.8, 1.5, 0.85, TROUSERS), ring(1.5, 0.85, 2.9, 1.1, PLAIN), ring(2.9, 1.1, 3.6, 0, PLAIN), ...more])

/** What the skin colours: a round head of radius `r` with hair and a face, open under its chin (and its hat), and bare arms from the shoulders to each of `hands`. */
function headAndArms(r: number, hair: string, hands: readonly Point[], hatted = false) {
  // Every head tips about its middle, so its face is laid out on it before it turns.
  const face = mergePainted([
    painted(new THREE.SphereGeometry(1, 6, hatted ? 2 : 3, 0, Math.PI * 2, hatted ? Math.PI / 4 : 0, Math.PI * (hatted ? 0.5 : 0.75)), (_x, y, z) => (y > 0.6 || z < 0 ? hair : PLAIN)),
    ...[-0.24, 0.24].map((x) => painted(new THREE.PlaneGeometry(0.17, 0.3), INK, [x, 0.2, 0.84], [-0.34, 0, 0])),
    painted(new THREE.CircleGeometry(0.26, 2, Math.PI, Math.PI), MOUTH, [0, -0.12, 0.88], [0.34, 0, 0]),
  ])
  return mergePainted([
    face.scale(r, r, r).rotateX(TILT).translate(0, 3.35 + r * 0.85, 0),
    ...hands.map((hand) => strand(new THREE.Vector3(Math.sign(hand[0]) * 0.95, 2.9, 0), new THREE.Vector3(...hand), 0.32, PLAIN)),
  ])
}

/** The figures a visitor at the rails is drawn as (`Visitor.figure`), facing +z, in `buildPersonGeometry`'s two parts: in a boater, waving, and a child with both arms up. Caller disposes. */
export const buildRailFolk = () => [
  {
    body: body(
      // A boater, level so the rider looks down on its brim: brim, dark band, flat crown.
      painted(new THREE.CircleGeometry(1.45, 7).rotateX(-Math.PI / 2), PLAIN, [0, 4.85, -0.1]),
      painted(new THREE.CylinderGeometry(0.8, 0.85, 0.6, 5, 1, true), TROUSERS, [0, 5.15, -0.1]),
      painted(new THREE.CircleGeometry(0.8, 5).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), PLAIN, [0, 5.45, -0.1]),
    ),
    head: headAndArms(0.95, HAIR, [[-1.45, 1.4, 0.4], [1.45, 1.4, 0.4]], true),
  },
  { body: body(), head: headAndArms(0.95, HAIR, [[-1.45, 1.4, 0.4], [1.8, 5, 0.3]]) },
  { body: body(), head: headAndArms(1.25, FAIR_HAIR, [[-1.9, 4.6, 0.4], [1.9, 4.6, 0.4]]) },
]
