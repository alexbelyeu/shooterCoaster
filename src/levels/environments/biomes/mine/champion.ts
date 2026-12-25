import * as THREE from 'three'
import { arrived, type Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, paintedPolygon, sunShaded } from '../../shared/paintedParts'

const FUR = '#7a3a72'
const DARK = '#3a1838'
const EMBER = '#ff5a26'
const EYE = '#ffc070'

const HITS = 8
/** Her wings' beat, seconds: spread to screech, then wrapped round her and the pups. */
const SPREAD = 1.5
const WRAPPED = 0.5
const beat = (age: number) => ((age % (SPREAD + WRAPPED)) + SPREAD + WRAPPED) % (SPREAD + WRAPPED)

/** A pup at `x`, `y`: every one the same count of vertices, so the draw range drops them one by one. */
const pup = ([x, y]: readonly number[]) =>
  mergePainted([
    paintedBall('#ffb03a', [x, y, 25], [11, 12, 9]),
    ...[-1, 1].flatMap((s) => [
      painted(new THREE.ConeGeometry(4, 12, 4), '#ffb03a', [x + 7 * s, y + 13, 25]),
      paintedBall(DARK, [x + 4 * s, y + 2, 34], [2.5, 3, 2]),
    ]),
  ])

/** A wing's outline from the shoulder's top: finger tips and the scallops between them. */
const WING = [[62, 74], [128, 34], [94, 12], [104, -34], [66, -22], [50, -66], [24, -36], [0, -46]] as const

/** One wing out to side `s`: a scalloped membrane fanned from her shoulder, with its bones. */
const wing = (s: number) =>
  mergePainted([
    paintedPolygon(WING.slice(1).flatMap(([x, y], i) => [0, 26, 0, WING[i][0] * s, WING[i][1], 0, x * s, y, 0]), EMBER),
    ...[0, 1, 3, 5].map((i) => {
      const [x, y] = WING[i]
      return painted(new THREE.BoxGeometry(Math.hypot(x, y - 26), 5, 5), DARK, [(x * s) / 2, (y + 26) / 2, 0], [0, 0, Math.atan2(y - 26, x * s)])
    }),
  ])

/** The mother of the colony (#2648), her pups clinging to her: she wraps her wings round them, and every hit while she screeches shakes one loose. */
export const champion: Champion = {
  label: 'Empty Nest!',
  from: 24.6,
  seconds: 4.6,
  ahead: 390,
  up: 45,
  targets: [{ x: 0, y: 0, radius: 72, hits: HITS }],
  build: () => [
    sunShaded(
      mergePainted([
        paintedBall(FUR, [0, -14, 0], [36, 56, 24]),
        paintedBall(FUR, [0, 58, 6], [33, 29, 25]),
        ...[-1, 1].flatMap((s) => [
          painted(new THREE.ConeGeometry(15, 50, 5), FUR, [23 * s, 96, 2], [0, 0, -0.25 * s]),
          painted(new THREE.ConeGeometry(8, 34, 5), EMBER, [22 * s, 92, 9], [0, 0, -0.25 * s]),
          paintedBall(EYE, [13 * s, 66, 27], [9, 10, 5]),
          paintedBall(DARK, [12 * s, 65, 32], [4, 6, 3]),
          painted(new THREE.ConeGeometry(4, 13, 4), '#ffffff', [8 * s, 43, 31], [Math.PI, 0, 0]),
          painted(new THREE.ConeGeometry(6, 20, 4), DARK, [13 * s, -72, 4], [Math.PI, 0, 0]),
        ]),
        paintedBall('#d8182c', [0, 44, 25], [14, 9, 6]),
      ]),
    ),
    wing(-1),
    wing(1),
    mergePainted([[0, 16], [-22, 4], [22, 4], [0, -10], [-22, -24], [22, -24], [0, -38], [0, -62]].map(pup)),
  ],
  pose(body, s) {
    const { age, left, jolt, end, beaten } = s
    const [, leftWing, rightWing, pups] = body.children
    const away = 1 - arrived(s)
    const flown = beaten ? end : 0
    const t = beat(age)
    // Opening over the first 0.15 s of a beat, closing over its last.
    const wrapped = end >= 0 || age < 0 ? 0 : THREE.MathUtils.clamp(Math.max(1 - t / 0.15, (t - SPREAD) / 0.15), 0, 1)
    const flap = 0.4 * Math.sin((9 + 8 * (1 - left)) * age) * (1 - wrapped)
    leftWing.position.set(-24, 18, 10 + 30 * wrapped)
    rightWing.position.set(24, 18, 12 + 32 * wrapped)
    leftWing.rotation.y = flap + 2.7 * wrapped
    rightWing.rotation.y = -flap - 2.7 * wrapped
    const { geometry } = pups as THREE.Mesh
    geometry.setDrawRange(0, (geometry.attributes.position.count / HITS) * Math.round(HITS * left))
    body.position.set(30 * Math.sin(1.3 * age), 10 * Math.sin(4 * age) + 230 * away + 200 * flown * flown, -300 * flown)
    body.rotation.set(0, 0, 0.12 * jolt * Math.sin(45 * age) + 0.08 * Math.sin(1.3 * age) + 5 * flown)
    body.scale.setScalar(1 + 0.08 * jolt)
  },
  open: (age) => beat(age) < SPREAD,
  sound: 'flutter',
  burst: nightBurst(['#ffb03a', EMBER, EYE], 'flutter', { gravity: -20 }),
}
