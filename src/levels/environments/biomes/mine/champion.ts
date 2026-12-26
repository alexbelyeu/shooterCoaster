import * as THREE from 'three'
import { batWing } from '@/entities/enemies/mineEnemyAssets'
import { clamp01 } from '@/utils/ease'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const FUR = '#7a3a72'
const DARK = '#3a1838'
const EMBER = '#ff5a26'
const EYE = '#ffc070'

const HITS = 8
/** Her wings' beat, seconds: spread to screech, then wrapped round her and the pups. */
const SPREAD = 1.5
const WRAPPED = 0.5
const beat = (age: number) => age % (SPREAD + WRAPPED)

/** A pup at `x`, `y`: every one the same count of vertices, so the draw range drops them one by one. */
const pup = ([x, y]: readonly number[]) =>
  mergePainted([
    paintedBall('#ffb03a', [x, y, 25], [11, 12, 9]),
    ...[-1, 1].flatMap((s) => [
      painted(new THREE.ConeGeometry(4, 12, 4), '#ffb03a', [x + 7 * s, y + 13, 25]),
      paintedBall(DARK, [x + 4 * s, y + 2, 34], [2.5, 3, 2]),
    ]),
  ])

/** The mother of the colony (#2648), her pups clinging to her: she wraps her wings round them, and every hit while she screeches shakes one loose. */
export const champion: Champion = {
  label: 'Empty Nest!',
  from: 23,
  seconds: 4.6,
  ahead: 260,
  tempo: 0.9,
  up: 20,
  targets: [{ x: 0, y: 0, radius: 72, hits: HITS }],
  build: () => [
    sunShaded(
      mergePainted([
        paintedBall(FUR, [0, -14, 0], [36, 56, 24]),
        paintedBall(FUR, [0, 58, 6], [33, 29, 25]),
        ...[-1, 1].flatMap((s) => [
          painted(new THREE.ConeGeometry(15, 50, 4), FUR, [23 * s, 96, 2], [0, 0, -0.25 * s]),
          painted(new THREE.ConeGeometry(8, 34, 4), EMBER, [22 * s, 92, 9], [0, 0, -0.25 * s]),
          paintedBall(EYE, [13 * s, 66, 27], [9, 10, 5]),
          paintedBall(DARK, [12 * s, 65, 32], [4, 6, 3]),
          painted(new THREE.ConeGeometry(4, 13, 4), '#ffffff', [8 * s, 43, 31], [Math.PI, 0, 0]),
          painted(new THREE.ConeGeometry(6, 20, 4), DARK, [13 * s, -72, 4], [Math.PI, 0, 0]),
        ]),
        paintedBall('#d8182c', [0, 44, 25], [14, 9, 6]),
      ]),
    ),
    // The bats' own wings, hung from her shoulders.
    ...[-1, 1].map((s) => mergePainted(batWing(s)).translate(-s, 0, 0).scale(26, 45, 26)),
    mergePainted([[0, 16], [-22, 4], [22, 4], [0, -10], [-22, -24], [22, -24], [0, -38], [0, -62]].map(pup)),
  ],
  pose(body, { age, phase, left, jolt, end, fall, away }) {
    const t = beat(age)
    const wrapped = end >= 0 ? 0 : age < 0 ? 1 : clamp01(Math.max(1 - t / 0.15, (t - SPREAD) / 0.15))
    for (let i = 0; i < 2; i++) {
      const wing = body.children[1 + i]
      const side = 2 * i - 1
      wing.position.set(24 * side, 18, 10 + 30 * wrapped + 3 * i) // the right one folds over the left
      wing.rotation.y = -side * (0.4 * Math.sin(9 * phase) * (1 - wrapped) + 2.7 * wrapped)
    }
    const { geometry } = body.children[3] as THREE.Mesh
    geometry.setDrawRange(0, (geometry.attributes.position.count / HITS) * Math.round(HITS * left))
    // Low over the drift's floor, or her ears leave a wide screen.
    body.position.set(30 * Math.sin(1.3 * age), 10 * Math.sin(4 * age) - 30 + 230 * away + 200 * fall * fall, -300 * fall)
    body.rotation.set(0, 0, 0.12 * jolt * Math.sin(45 * age) + 0.08 * Math.sin(1.3 * age) + 5 * fall)
    body.scale.setScalar(1 + 0.08 * jolt)
  },
  open: (age) => beat(age) < SPREAD,
  burst: nightBurst(['#ffb03a', EMBER, EYE], 'flutter', { gravity: -20 }),
}
