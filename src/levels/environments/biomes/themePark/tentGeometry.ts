import * as THREE from 'three'
import { mergePainted, painted } from '../../shared/paintedParts'
import { TENT_SINK } from './parkSpec'

// A big top's canvas, before its placement's `scale`. All of it is measured down from the eaves (y 16): tents sink into
// slopes (`TENT_SINK`), so what shows under them differs all round (#2861).

const EAVES = 16
const WALL_R = 24
const ROOF_R = 25
const STRIPE = Math.PI / 12

/** A doorway `w` to either side with a pointed top, down to the sunk foot of the wall. */
const doorway = (w: number, color: string, z: number) => [
  painted(new THREE.PlaneGeometry(2 * w, 8 + TENT_SINK), color, [0, (8 - TENT_SINK) / 2, z]),
  painted(new THREE.CircleGeometry(1, 3), color, [0, 8 + w / 2, z], [0, 0, Math.PI / 2], [w, w * 1.2, 1]),
]

/** Every other stripe from `first`, roof and wall in one line, and the scallop hanging over the stripe beside it, so the edge reads. */
const canvas = (first: number) =>
  Array.from({ length: 12 }, (_, i) => (first + 2 * i) * STRIPE).flatMap((a) => [
    new THREE.ConeGeometry(ROOF_R, 40, 1, 1, true, a, STRIPE).translate(0, EAVES + 20, 0),
    new THREE.CylinderGeometry(WALL_R, WALL_R, EAVES + TENT_SINK, 1, 1, true, a, STRIPE).translate(0, (EAVES - TENT_SINK) / 2, 0),
    new THREE.CircleGeometry(3.26, 5, Math.PI, Math.PI).translate(0, EAVES, ROOF_R).rotateY(a + STRIPE * 1.5),
  ].map((g) => painted(g, '#ffffff')))

/**
 * A sideshow poster in the fair's paint: a gilt star on a sunburst, lined out in gilt on oxblood. It hangs `side` sixths of
 * the wall round from the door, which faces local +z; a negative side's hangs under its neighbour, seen where the hill falls away.
 */
const poster = (side: number) =>
  [
    painted(new THREE.PlaneGeometry(9.6, 9.6), '#e9b53d'),
    painted(new THREE.PlaneGeometry(8.8, 8.8), '#5b1220', [0, 0, 0.3]),
    painted(new THREE.CircleGeometry(4, 20), (x, y) => (Math.floor((Math.atan2(y, x) / Math.PI) * 10) % 2 ? '#d9301f' : '#f6e7c1'), [0, 0, 0.6]),
    ...[1, 2, 3, 4, 5].map((k) => painted(new THREE.CircleGeometry(1, 3), '#e9b53d', [0, 0, 0.9], [0, 0, 0.31 + k * 1.26], [3.4, 0.9, 1])),
  ].map((g) => g.translate(0, side < 0 ? -4 : 7, WALL_R + 0.2).rotateY((side * Math.PI) / 3))

/** The white canvas with its ropes, posters and door frame; the stripes an instance's colour paints; the light in the open door. */
export const buildTent = () => ({
  tentBase: mergePainted([
    ...canvas(0),
    ...doorway(5, '#d9301f', WALL_R + 0.6),
    ...[1, 2, 3, 4, 5, -1].flatMap(poster),
    // Guy ropes, from the eaves to 29 out at y 0 and on into the ground: inside the 40 a big top keeps from the rails.
    ...Array.from({ length: 12 }, (_, i) =>
      painted(new THREE.CylinderGeometry(0.2, 0.2, 31, 3).rotateX(-0.245).translate(0, 1, 28.75).rotateY((2 * i + 1) * STRIPE), '#f6e7c1')),
  ]),
  tentStripes: mergePainted(canvas(1)),
  tentLight: mergePainted([...doorway(4, '#c8641c', WALL_R + 0.9), ...doorway(2.4, '#ffcf70', WALL_R + 1.2)]),
})
