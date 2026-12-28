import * as THREE from 'three'
import { painted } from '../../shared/paintedParts'
import { VOLCANO_SITE } from '../../volcanoGeometry'
import { INFERNO_TOWER } from './plug'

/** A stone of the cone's inside: its middle on the ground plane from the drop tower (`ahead` east, `side` south), its top and foot over the volcano's base, the radius of each, and the width of the lava pouring off its top towards the tower. */
type Stone = readonly [ahead: number, side: number, top: number, foot: number, topRadius: number, footRadius: number, fall?: number]

/**
 * The inside of the volcano as the drop tower shows it (#2949), near to far, and the stones on its way out. All of it
 * stands clear of the rails and of the lines from the tower's top to the plug's seams and the imps under it (`throat.test.ts`).
 */
export const THROAT: readonly Stone[] = [
  // Near: rock hanging from the wall leaning over the car, and a stack beside the tower, all of which it falls past.
  [250, -150, 1000, 400, 80, 5],
  [250, 150, 1000, 330, 80, 5],
  [175, -140, 395, -60, 60, 52, 84],
  // Middle: stacks standing on the floor behind the imps' line and beside it.
  [1200, 350, 330, -60, 90, 80, 80],
  [1200, -350, 270, -60, 90, 80, 80],
  [640, 480, 330, -60, 90, 80, 80],
  // Far: shelves out of the wall across the cone, and rock hanging over them.
  [1500, -480, 620, 420, 260, 80, 100],
  [1500, 480, 560, 420, 260, 80, 100],
  [1300, -190, 1150, 700, 200, 5],
  [1200, 350, 1150, 700, 200, 5],
  // The way out: a tower of rock past the outside of the turn west onto the camelbacks, left of the golem king on an upright phone.
  [-1290, 2150, 720, -120, 125, 110, 220],
]

/** The stones' basalt, each one's sides broken by a wobble that is the same where two of its corners meet. */
const stoneGeometry = (baseY: number) => ([ahead, side, top, foot, topRadius, footRadius]: Stone): THREE.BufferGeometry => {
  const geo = new THREE.CylinderGeometry(topRadius, footRadius, top - foot, 7, 12)
  const at = geo.attributes.position
  for (let i = 0; i < at.count; i++) {
    const k = 1 + 0.2 * Math.sin(2 * Math.atan2(at.getZ(i), at.getX(i)) + at.getY(i) * 0.05)
    at.setXYZ(i, at.getX(i) * k, at.getY(i), at.getZ(i) * k)
  }
  return painted(geo, '#a54', [INFERNO_TOWER.x + ahead, baseY + (top + foot) / 2, VOLCANO_SITE.z + side])
}

export const throatRocks = (baseY: number): THREE.BufferGeometry[] => THROAT.map(stoneGeometry(baseY))

/** The lava off the stones, for the rivers' material, each facing the tower from its stone's lip down to the floor. */
export const throatFalls = (baseY: number): THREE.BufferGeometry[] =>
  THROAT.flatMap(([ahead, side, top, , radius, , width]) => width
    ? new THREE.PlaneGeometry(width, top + 40)
      .translate(0, top / 2 - 20, radius * 1.2)
      .rotateY(Math.atan2(-ahead, -side))
      .translate(INFERNO_TOWER.x + ahead, baseY, VOLCANO_SITE.z + side)
    : [])
