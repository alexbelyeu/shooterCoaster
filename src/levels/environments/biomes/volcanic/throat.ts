import * as THREE from 'three'
import { painted } from '../../shared/paintedParts'
import { VOLCANO_SITE, coneRibbons } from '../../volcanoGeometry'
import { INFERNO_TOWER } from './plug'

/** From the drop tower, east and south; heights over the volcano's base; `fall` the width of the lava pouring off it towards the tower. */
type Stone = readonly [ahead: number, side: number, top: number, foot: number, topRadius: number, footRadius: number, fall?: number]

/** The inside of the volcano as the drop tower shows it (#2949), clear of the rails and of the sight lines to the plug's seams and the imps (`throat.test.ts`). */
const THROAT: readonly Stone[] = [
  // Near: rock hanging from the wall leaning over the car, and a stack beside the tower.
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

/** The wobble goes twice round, so the cylinder's seam stays closed. */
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

/** Lava down the inner wall either side of the hole the car leaves by (#3175). */
const EXIT_FALLS = [
  { angle: 2.38, bottomY: 0, width: 80 },
  { angle: 2.53, bottomY: 0, width: 80 },
]
/** Off the cone's drawn wall, whose flat facets reach ~10 inside the true one. */
const INSIDE_LIFT = -22

/** For the rivers' material. */
export const throatFalls = (baseY: number): THREE.BufferGeometry[] => [
  coneRibbons(EXIT_FALLS, INSIDE_LIFT).translate(VOLCANO_SITE.x, baseY, VOLCANO_SITE.z),
  ...THROAT.flatMap(([ahead, side, top, , radius, , width]) => width
    ? new THREE.PlaneGeometry(width, top + 40)
      .translate(0, top / 2 - 20, radius * 1.2)
      .rotateY(Math.atan2(-ahead, -side))
      .translate(INFERNO_TOWER.x + ahead, baseY, VOLCANO_SITE.z + side)
    : []),
]
