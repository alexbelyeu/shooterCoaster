import * as THREE from 'three'
import { sfx } from '@/audio/sfx'
import { GOLDEN_TARGET_DEATH_STYLE } from '@/effects/deathStyles'
import type { NightSight } from '../../shared/nightSight'
import { mergePainted, painted } from '../../shared/paintedParts'

/** The slope it falls down, radians off straight down. */
const SLANT = 0.6

/** A shooting star (#2510): one hit before it is gone bursts among the crows. */
export const nightSight: NightSight = {
  label: 'Make a Wish!',
  seconds: 2.8,
  visits: [
    { from: 6.4, at: 11, side: 0, up: 120 },
    { from: 19.1, at: 21.5, side: -50, up: 90 },
    { from: 30.4, at: 34.6, side: -100, up: 0 },
  ],
  radius: 34,
  // Its tail trails up the slope behind it, pale gold thinning to blue.
  build: () =>
    mergePainted([
      painted(new THREE.OctahedronGeometry(14), '#ffffff'),
      painted(new THREE.OctahedronGeometry(9).scale(3, 0.35, 0.35), '#fff0b0'),
      painted(new THREE.ConeGeometry(8, 70, 6), '#ffd980', [0, 38, 0]),
      painted(new THREE.ConeGeometry(4, 170, 6), '#7fa8ff', [0, 88, 0]),
    ]).rotateZ(SLANT),
  pose(mesh, k) {
    mesh.scale.setScalar(1.2)
    const fall = 260 * (k - 0.5)
    mesh.position.set(fall * Math.tan(SLANT), -fall, 0)
  },
  // Two: at five it left the rider nothing to shoot at 10, 20 and 31 s (#3404).
  blast: { reach: 0.6, targets: 2 },
  sound: 'zap',
  call: () => sfx().starChime(0),
  burst: { ...GOLDEN_TARGET_DEATH_STYLE, scale: 3 },
}
