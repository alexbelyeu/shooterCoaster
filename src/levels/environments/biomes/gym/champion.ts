import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const FUR = '#4a4468'
const PINK = '#ff7fa0'
const CREAM = '#fff0d0'

/** His distance, size and moves against his modelled size: nearer than the dust that took a beginner's shots at him (#3331). */
const NEAR = 0.5

/** Where each hit's chalk lands on him, in the order they come. */
const CHALK = [[-32, 74], [30, 24], [4, 92], [-38, 20], [42, 66]]

/** A rat in the biggest chalk bag in the gym (#2655): every hit claps more chalk on him and swells his nose, till he sneezes himself out of it. */
export const champion: Champion = {
  label: 'Bless You!',
  from: 24.8,
  seconds: 5.4, // a beginner's five hits (#3331); from 30.3 s an upright phone's look leaves him
  ahead: 270 * NEAR,
  clear: 120 * NEAR,
  tempo: 2,
  up: 0,
  targets: [{ x: 0, y: 10, radius: 90, hits: CHALK.length }],
  build: () => [
    sunShaded(
      mergePainted([
        paintedBall('#ff3b2a', [0, -58, 0], [80, 66, 64]),
        painted(new THREE.TorusGeometry(76, 9, 6, 14), '#ffc21a', [0, -60, 0], [1.57, 0, 0], [1, 0.82, 1]),
        painted(new THREE.TorusGeometry(72, 13, 6, 14), CREAM, [0, -20, 0], [1.57, 0, 0]),
        painted(new THREE.CylinderGeometry(3, 3, 400, 4), CREAM, [0, 190, -50]),
      ]),
    ),
    sunShaded(
      mergePainted([
        paintedBall(FUR, [0, -6, 0], [58, 50, 44]),
        paintedBall(FUR, [0, 50, 8], [56, 46, 42]),
        paintedBall(CREAM, [0, 32, 40], [30, 20, 26]),
        painted(new THREE.BoxGeometry(16, 20, 5), '#ffffff', [0, 12, 56]),
        ...eyes('#1b1430', 25, 64, 44),
        ...[-1, 1].flatMap((s) => [
          paintedBall(FUR, [50 * s, 92, 0], [32, 34, 9]),
          paintedBall(PINK, [50 * s, 92, 6], [22, 24, 8]),
          paintedBall(PINK, [40 * s, -12, 66], [18, 12, 12]),
        ]),
      ]),
    ),
    sunShaded(paintedBall(PINK, [0, 0, 0], [11, 10, 10])),
    ...CHALK.map(([x, y]) => paintedBall('#ffffff', [x, y, 34], [21, 18, 18])),
  ],
  pose({ children, position, rotation, scale }, { age, phase, left, jolt, fall, away }) {
    const [bag, rat, nose] = children
    const full = 1 - left
    bag.position.y = -700 * fall * fall
    rat.position.set(0, (4 + 8 * full) * Math.sin(5 * phase) - 110 * away + 260 * fall, -1800 * fall)
    for (let i = 2; i < children.length; i++) {
      children[i].position.copy(rat.position)
      children[i].visible = i < 2.5 + CHALK.length * full
    }
    nose.position.y += 46
    nose.position.z += 60
    nose.scale.setScalar(1 + 1.4 * full + 0.4 * jolt)
    // The rider climbs straight up at him, then levels off: he leans over to look down, so his face is what comes in, not the bag's underside.
    const lean = 1.7 * (1 - THREE.MathUtils.smoothstep(age, -0.6, 1.1))
    // Further back with every "ah", and off backwards with the "choo".
    rotation.x = lean + 0.3 * jolt - 0.4 * full
    // Let down on his rope from the roof, on under the beam before the alarm, and hauled back up.
    const up = 420 * away * away + 70 * Math.max(0, 1 - age) - 55 * THREE.MathUtils.smoothstep(age, 1.1, 1.7)
    position.set(5 + 14 * Math.sin(phase), up * Math.cos(lean), up * Math.sin(lean)).multiplyScalar(NEAR)
    scale.setScalar(NEAR)
    rotation.z = 0.06 * Math.sin(phase)
  },
  burst: nightBurst(['#ffffff', CREAM], 'chalk', { up: 30 }),
}
