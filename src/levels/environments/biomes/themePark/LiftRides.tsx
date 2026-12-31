import * as THREE from 'three'
import { flipWinding, mergePainted, painted, paintedAt, pose, type Paint } from '../../shared/paintedParts'
import { spinningRide } from '../../SwingRide'
import { CANOPY_HOLE, CANOPY_RADIUS, CANOPY_Y, DROP_TOWER, HORSE_DROP, HORSE_RING, dropCarY } from './liftRides'
import { carouselLit } from './lampsOn.hot'
import { PALETTE } from './parkSpec'

const RED = '#c8102e'
const CREAM = '#f4efe6'
const GOLD = '#ffd23f'
/** The canopy's sides: twelve stripes, each two sides red and one cream, so it stands dark against the sky. */
const SIDES = 36
/** Horses round the canopy, seats round the tower's car. */
const ROUND = 9

type Vec3 = [number, number, number]

const panel: Paint = (x, _y, z) => (Math.sin((SIDES / 3) * Math.atan2(z, x)) > -0.5 ? RED : CREAM)

/** The canopy's three bands: its panels, their valance and the gold rim round the open middle. */
const bands = () =>
  (
    [
      [CANOPY_HOLE, CANOPY_RADIUS, CANOPY_Y - 3, panel],
      [CANOPY_RADIUS, CANOPY_RADIUS, CANOPY_Y - 9, panel],
      [CANOPY_HOLE, CANOPY_HOLE, CANOPY_Y, GOLD],
    ] as const
  ).map(([top, bottom, y, color]) => painted(new THREE.CylinderGeometry(top, bottom, 6, SIDES, 1, true), color, [0, y, 0]))

/** `add` once for each of `ROUND` places in a circle, handed what puts a part there: x along the circle, z out from its middle. */
function round(radius: number, y: number, add: (put: (geo: THREE.BufferGeometry, color: Paint, at?: Vec3, turn?: number) => void, i: number) => void) {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < ROUND; i++) {
    const place = pose([0, y, 0], [0, (i / ROUND) * Math.PI * 2, 0]).multiply(pose([0, 0, radius]))
    add((geo, color, at = [0, 0, 0], turn = 0) => parts.push(paintedAt(geo, color, place.clone().multiply(pose(at, [0, 0, turn])))), i)
  }
  return parts
}

/** The canopy, seen from both sides with the sun on it (canvas glows from underneath), and the horses under it. */
export const buildCanopy = () =>
  mergePainted([
    ...bands(),
    ...bands().map(flipWinding),
    ...round(HORSE_RING, CANOPY_Y - HORSE_DROP, (put, i) => {
      put(new THREE.BoxGeometry(2, 10, 2), GOLD, [0, 7, 0])
      put(new THREE.CylinderGeometry(3, 4, 15, 6), PALETTE[i % 6], [0, 0, 0], Math.PI / 2)
      put(new THREE.CylinderGeometry(1.4, 2.6, 10, 6), CREAM, [8.5, 5, 0], -0.5)
      put(new THREE.CylinderGeometry(1.4, 2.6, 10, 6), CREAM, [12, 8.5, 0], -2)
      for (const x of [-6, 6]) put(new THREE.BoxGeometry(2, 10, 2), CREAM, [x, -6, 0], x / 9)
    }),
  ])

/** A mast each side of the rails, out at the canopy's edge. */
const buildMasts = () =>
  mergePainted([-CANOPY_RADIUS, CANOPY_RADIUS].map((z) => painted(new THREE.CylinderGeometry(3, 4, 140, 12), GOLD, [0, 60, z])))

const buildColumn = () =>
  mergePainted([
    painted(new THREE.CylinderGeometry(6, 6, DROP_TOWER.height, 10, 10, true), (_x, y) => ((y + DROP_TOWER.height / 2) % 62 > 31 ? RED : CREAM), [0, DROP_TOWER.height / 2, 0]),
    painted(new THREE.CylinderGeometry(16, 13, 16, 12), GOLD, [0, DROP_TOWER.height, 0]),
  ])

/** The car: a ring of seats round a gold collar. */
export const buildCar = () =>
  mergePainted([
    painted(new THREE.CylinderGeometry(16, 13, 16, 12), GOLD),
    ...round(DROP_TOWER.car - 4, 0, (put, i) => put(new THREE.BoxGeometry(9, 15, 7), PALETTE[i % 6])),
  ])

/** Turning over the lift, which climbs out through its middle. */
export const GreatCarousel = spinningRide(buildMasts, buildCanopy, 0.35, false, undefined, carouselLit)
/** Its car falls past the rider at the top of the lift. */
export const DropTower = spinningRide(buildColumn, buildCar, 0.3, false, dropCarY)
