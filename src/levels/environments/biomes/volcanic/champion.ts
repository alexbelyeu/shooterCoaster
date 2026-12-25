import * as THREE from 'three'
import { arrived, type Champion, type ChampionTarget } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const GOLD = '#ffc21a'
const ROCK = '#4a3440'
const LAVA = '#ff5a1a'
const IMP = '#ff7a1a'
const EYE = '#fff04a'

const box = (color: string, at: [number, number, number], size: [number, number, number], turn = 0) =>
  painted(new THREE.BoxGeometry(...size), color, at, [0, 0, turn])

/** The bearers across the litter's pole: three hits for each at the ends, two for each inside. */
const BEARERS: readonly ChampionTarget[] = [-90, -32, 32, 90].map((x) => ({ x, y: -72, radius: 31, hits: Math.abs(x) > 50 ? 3 : 2 }))

/** A king of the golems too grand to walk (#2648): four imps carry his throne. Each one shot tips it his way, and the last drops him. */
export const champion: Champion = {
  label: 'Dethroned!',
  from: 26.5,
  seconds: 4.5, // to the phoenix's rise (`rareSight.ts`)
  ahead: 290,
  up: 25,
  targets: BEARERS,
  build: () => [
    sunShaded(
      mergePainted([
        box(GOLD, [0, -38, 0], [250, 9, 9]),
        box('#c8102e', [0, 32, -26], [104, 128, 8]),
        ...[-54, 54].flatMap((x) => [box(GOLD, [x, 26, -24], [10, 144, 12]), paintedBall(GOLD, [x, 102, -24], [11, 11, 11])]),
        box(GOLD, [0, -26, 0], [124, 14, 56]),
        // The king: a boulder of a body, seams alight, fists on his knees.
        paintedBall(ROCK, [0, 14, 4], [46, 40, 28]),
        paintedBall(ROCK, [0, 62, 8], [26, 23, 22]),
        ...[-1, 1].flatMap((s) => [
          paintedBall(ROCK, [46 * s, 22, 10], [17, 24, 17]),
          paintedBall(ROCK, [38 * s, -12, 26], [15, 13, 14]),
          box(EYE, [10 * s, 64, 29], [11, 6, 4], 0.35 * s),
          box(LAVA, [16 * s, 12, 31], [5, 34, 4], 0.5 * s),
        ]),
        box(LAVA, [0, 50, 29], [22, 5, 4]),
        painted(new THREE.CylinderGeometry(27, 23, 15, 10), GOLD, [0, 88, 6]),
        ...[-20, -7, 7, 20].map((x) => painted(new THREE.ConeGeometry(7, 24, 4), GOLD, [x, 104, 14])),
        paintedBall('#ff2f4a', [0, 88, 31], [6, 6, 4]),
      ]),
    ),
    ...BEARERS.map(() =>
      sunShaded(
        mergePainted([
          paintedBall(IMP, [0, -8, 0], [17, 19, 15]),
          paintedBall(IMP, [0, 16, 3], [19, 16, 16]),
          ...[-1, 1].flatMap((s) => [
            painted(new THREE.ConeGeometry(5, 18, 5), '#fff0c8', [13 * s, 34, 2], [0, 0, -0.4 * s]),
            box(EYE, [7 * s, 18, 18], [8, 6, 4], 0.4 * s),
            box('#c2410c', [19 * s, 20, 0], [7, 36, 7], -0.2 * s),
            box('#c2410c', [8 * s, -32, 0], [8, 20, 9]),
          ]),
          box('#3a0d0a', [0, 6, 18], [16, 4, 4]),
        ]),
      ),
    ),
  ],
  pose(body, s) {
    const { age, jolt, out, end, beaten } = s
    const fall = beaten ? end : 0
    const leaving = 1 - arrived(s)
    let tip = 0
    let down = 0
    for (let i = 0; i < out.length; i++) {
      const imp = body.children[i + 1]
      const gone = Math.max(0, out[i])
      if (out[i] >= 0) {
        const share = Math.min(1, gone * 4)
        tip -= BEARERS[i].x * share
        down += share
      }
      const step = Math.sin(11 * age + 2 * i)
      imp.position.set(
        BEARERS[i].x * (1 + 0.5 * gone),
        BEARERS[i].y + 7 * Math.abs(step) + 190 * gone - 420 * gone * gone,
        0,
      )
      imp.rotation.z = 0.12 * step + 9 * gone
      imp.visible = gone < 1.2
    }
    // Up out of the lava as they come, off to the right if they get away.
    body.position.set(end >= 0 ? 420 * leaving : 0, (end < 0 ? -260 * leaving : 0) + 5 * Math.abs(Math.sin(11 * age)) - 9 * down - 330 * fall * fall, 0)
    body.rotation.set(0.9 * fall, 0, 0.0028 * tip + 0.05 * jolt * Math.sin(40 * age) + 1.6 * fall)
  },
  blast: { reach: 2, targets: 4 },
  sound: 'crunch',
  burst: nightBurst([GOLD, LAVA, ROCK], 'crunch', { gravity: 60, size: 6 }),
}
