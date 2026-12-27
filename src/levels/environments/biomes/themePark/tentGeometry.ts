import * as THREE from 'three'
import { mergePainted, painted, paintedPolygon, strand } from '../../shared/paintedParts'
import { TENT_SINK } from './parkSpec'

// A big top's canvas, before its placement's `scale`. All of it is measured down from the eaves (y 16): tents sink into
// slopes (`TENT_SINK`), so what shows under them differs all round (#2861).

const EAVES = 16
const WALL_R = 24
const ROOF_R = 25
const STRIPE = Math.PI / 12
/** Guy ropes run from the eaves to this far out at y 0, and on into the ground: inside the 40 a big top keeps from the rails, and the title's coaster clears them. */
export const ROPE_REACH = 29
const ROPE_SINK = 14
/** The door faces a tent's local +z, a poster on every other sixth of the wall. */
const SIXTH = Math.PI / 3

/** A star's points, or a door's: `[x, y]` corners fanned round the first. */
const fan = (points: number[][], color: string, z: number) =>
  paintedPolygon(points.slice(2).flatMap((p, i) => [...points[0], z, ...points[i + 1], z, ...p, z]), color)

const doorway = (grow: number, color: string, z: number) =>
  fan([[0, 13 + grow], [-3.4 - grow, 8], [-4.5 - grow, -TENT_SINK], [4.5 + grow, -TENT_SINK], [3.4 + grow, 8]], color, z)

const star = (r: number, color: string, z: number) =>
  fan([[0, 0], ...Array.from({ length: 11 }, (_, i) => [r, r * 0.42].map((k) => [-Math.sin(i * 0.2 * Math.PI) * k, Math.cos(i * 0.2 * Math.PI) * k])[i % 2])], color, z)

/** Every other stripe from `first`, roof and wall in one line, and the scallop hanging over the stripe beside it, so the edge reads. */
const canvas = (first: number) =>
  Array.from({ length: 12 }, (_, i) => (first + 2 * i) * STRIPE).flatMap((a) => [
    new THREE.ConeGeometry(ROOF_R, 40, 1, 1, true, a, STRIPE).translate(0, EAVES + 20, 0),
    new THREE.CylinderGeometry(WALL_R, WALL_R, EAVES + TENT_SINK, 1, 1, true, a, STRIPE).translate(0, (EAVES - TENT_SINK) / 2, 0),
    new THREE.CircleGeometry(ROOF_R * Math.sin(STRIPE / 2), 5, Math.PI, Math.PI).translate(0, EAVES, ROOF_R).rotateY(a + STRIPE * 1.5),
  ].map((g) => painted(g, '#ffffff')))

/** A sideshow poster in the fair's paint: the gallery's gilt star on a sunburst, lined out in gilt on oxblood. */
const poster = (y: number) =>
  [
    painted(new THREE.PlaneGeometry(9.6, 9.6), '#e9b53d'),
    painted(new THREE.PlaneGeometry(8.8, 8.8), '#5b1220', [0, 0, 0.3]),
    painted(new THREE.CircleGeometry(4, 20), (x, y) => (Math.floor((Math.atan2(y, x) / Math.PI) * 10) % 2 ? '#d9301f' : '#f6e7c1'), [0, 0, 0.6]),
    star(3.4, '#1b110d', 0.9),
    star(2.8, '#e9b53d', 1.2),
  ].map((g) => g.translate(0, y, WALL_R + 0.2))

/** The white canvas with its ropes, posters and door frame; the stripes an instance's colour paints; the light in the open door. */
export const buildTent = () => ({
  tentBase: mergePainted([
    ...canvas(0),
    doorway(1, '#d9301f', WALL_R + 0.6),
    // The two beside the door have another under them, seen where the hill falls away.
    ...[[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [1, -4], [5, -4]].flatMap(([k, y]) => poster(y).map((g) => g.rotateY(k * SIXTH))),
    ...Array.from({ length: 12 }, (_, i) => {
      const rope = (r: number, y: number) => new THREE.Vector3(0, y, r).applyAxisAngle(THREE.Object3D.DEFAULT_UP, (i + 0.5) * 2 * STRIPE)
      return strand(rope(ROPE_REACH + ((ROPE_REACH - ROOF_R) * ROPE_SINK) / EAVES, -ROPE_SINK), rope(ROOF_R, EAVES), 0.22, '#e8dcc0')
    }),
  ]),
  tentStripes: mergePainted(canvas(1)),
  tentLight: mergePainted([doorway(0, '#c8641c', WALL_R + 0.9), doorway(-1.6, '#ffcf70', WALL_R + 1.2)]),
})
