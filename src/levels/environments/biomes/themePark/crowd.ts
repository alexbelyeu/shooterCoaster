import * as THREE from 'three'

// The fair's toy visitors and flower beds, shared by the title park and level 1's (#1192).

export const SHIRTS = ['#e2302a', '#2f6fd6', '#f2c230', '#3aa655', '#ffffff', '#d04fc4', '#ff8a2a', '#2a2a40'].map((c) => new THREE.Color(c))
export const SKINS = ['#f0c8a0', '#8a5a3c', '#e8b48a', '#c68e5e'].map((c) => new THREE.Color(c))
export const FLOWERS = ['#ff3d6e', '#ffd23f', '#b04fe0', '#ff8a2a'].map((c) => new THREE.Color(c))

/** A visitor at scale 1 stands 5 units tall: a body (one draw, shirts) and a head (one draw, skins). Caller disposes. */
export function buildPersonGeometry() {
  return {
    body: new THREE.CylinderGeometry(0.75, 1.1, 3.4, 4, 1, true).translate(0, 1.7, 0),
    head: new THREE.OctahedronGeometry(0.78).translate(0, 4.2, 0),
  }
}

/** A flower bed's box, tinted per instance. Caller disposes. */
export const buildPlanterGeometry = () => new THREE.BoxGeometry(9.5, 1, 3.6).translate(0, 0.5, 0)
