import * as THREE from 'three'
import { mergePainted, painted } from '../../shared/paintedParts'

// The fair's toy visitors and flower colours (#1192), drawn by `FairFolk.tsx`; level 1's gardens plant the same flowers.

export const SHIRTS = ['#e2302a', '#2f6fd6', '#f2c230', '#3aa655', '#ffffff', '#d04fc4', '#ff8a2a', '#2a2a40'].map((c) => new THREE.Color(c))
export const SKINS = ['#f0c8a0', '#8a5a3c', '#e8b48a', '#c68e5e'].map((c) => new THREE.Color(c))
export const FLOWERS = ['#ff3d6e', '#ffd23f', '#b04fe0', '#ff8a2a'].map((c) => new THREE.Color(c))

/** What a shirt's or a skin's tint is multiplied by: left as it is, or the hair on a head. */
export const PLAIN = '#ffffff'
export const HAIR = '#6a4a3a'

/** A visitor seen from afar, facing +z, 5 units tall at scale 1: 16 triangles, as the title park's budget holds 520 of them. Caller disposes. */
export function buildPersonGeometry() {
  // Shoulders sloping from the neck, then a body tapering to a point 8 under the ground: no open top to see into.
  const body = mergePainted([
    painted(new THREE.ConeGeometry(1.2, 0.9, 4, 1, true), PLAIN, [0, 3.25, 0]),
    painted(new THREE.ConeGeometry(1.2, 10.8, 4, 1, true), PLAIN, [0, -2.6, 0], [Math.PI, 0, 0]),
  ]).scale(1, 1, 0.8)
  // Its hair lies over the back and the crown.
  const head = painted(new THREE.OctahedronGeometry(0.95), (_x, _y, z) => (z < 0 ? HAIR : PLAIN), [0, 4.2, 0], [0.6, 0, 0])
  return { body, head }
}
