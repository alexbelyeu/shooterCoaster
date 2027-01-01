import * as THREE from 'three'
import { FIRE_IMP_ARMS_GEO, FIRE_IMP_BODY_GEO, FIRE_IMP_EYES_GEO } from '@/entities/enemies/infernoEnemyAssets'
import type { Champion, ChampionTarget } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const GOLD = '#ffc21a'
const ROCK = '#4a2414'
const LAVA = '#ff5a1a'
const EYE = '#ffe25a'

/** His distance, size and moves against his modelled size: nearer than the golems that took a beginner's shots at him (#3331). */
const NEAR = 0.5

const box = (color: string, at: [number, number, number], size: [number, number, number], turn = 0) =>
  painted(new THREE.BoxGeometry(...size), color, at, [0, 0, turn])

/** The bearers across the litter's pole. Five hits in all: a beginner's one a second beats him (#3331). */
const BEARERS: readonly ChampionTarget[] = [1, 1, 2, 1].map((hits, i) => ({ x: 60 * i - 90, y: -72, radius: 31, hits }))

/** A king of the golems too grand to walk (#2648): four imps carry his throne. Each one shot tips it his way, and the last drops him. */
export const champion: Champion = {
  label: 'Dethroned!',
  from: 24.8,
  seconds: 5.5, // its window ends before the phoenix's rise (`rareSight.ts`)
  ahead: 290 * NEAR,
  tempo: 0,
  up: 25 * NEAR,
  clear: 120 * NEAR,
  targets: BEARERS,
  build: () => [
    sunShaded(
      mergePainted([
        box(GOLD, [0, -38, 0], [250, 9, 9]),
        box('#c8102e', [0, 32, -26], [104, 128, 8]),
        box(GOLD, [0, 26, -32], [122, 146, 8]),
        box(GOLD, [0, -26, 0], [124, 14, 56]),
        // The king: a boulder of a body, seams alight, fists on his knees.
        paintedBall(ROCK, [0, 14, 4], [46, 40, 28]),
        paintedBall(ROCK, [0, 62, 8], [26, 23, 23]),
        ...[-1, 1].flatMap((s) => [
          paintedBall(ROCK, [46 * s, 22, 8], [17, 24, 17]),
          paintedBall(ROCK, [38 * s, -10, 26], [15, 13, 14]),
          box(LAVA, [16 * s, 12, 31], [5, 34, 4], 0.5 * s),
          box(EYE, [10 * s, 62, 28], [10, 6, 4], 0.4 * s),
        ]),
        painted(new THREE.CylinderGeometry(27, 23, 15, 10), GOLD, [0, 88, 8]),
        ...[-20, -7, 7, 20].map((x) => painted(new THREE.ConeGeometry(7, 24, 4), GOLD, [x, 104, 14])),
      ]),
    ),
    // The world's own imps, their fists turned up to the pole.
    ...BEARERS.map(() =>
      mergePainted([
        FIRE_IMP_BODY_GEO.clone(),
        FIRE_IMP_EYES_GEO.clone(),
        FIRE_IMP_ARMS_GEO.clone().scale(1, -2, -1).translate(0, 6, 0),
      ]).translate(0, -5, 0).scale(6, 6, 6),
    ),
  ],
  pose(body, { age, jolt, out, end, fall, away }) {
    let tip = 0
    let down = 0
    for (let i = 0; i < out.length; i++) {
      const imp = body.children[i + 1]
      const { x, y } = BEARERS[i]
      const gone = Math.max(0, out[i])
      const share = Math.min(1, 4 * gone)
      tip -= x * share
      down += share
      const step = Math.sin(11 * age + 2 * i)
      imp.position.set(x * (1 + 0.5 * gone), y + 7 * Math.abs(step) - 330 * gone * gone, 0)
      imp.rotation.z = 0.12 * step + 9 * gone
    }
    // Up out of the lava as they come, off to the right if they get away.
    body.position.set(end >= 0 ? 420 * away : 0, (end < 0 ? -260 * away : 0) - 9 * down - 330 * fall * fall, 0).multiplyScalar(NEAR)
    body.scale.setScalar(NEAR)
    body.rotation.z = 0.0028 * tip + 0.03 * jolt + 1.6 * fall
  },
  blast: { reach: 2, targets: 4 },
  burst: nightBurst([GOLD, '#ff6a10', ROCK], 'crunch', { gravity: 60, size: 6 }),
}
