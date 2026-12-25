import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { plated, type Plate } from '../../shared/paintedParts'

const RED = '#ff2a3c'
const FLAME = '#ff8a14'
const GOLD = '#ffe25a'
const WHITE = '#fffbe0'

/** The phoenix from behind, wings spread, back to front: its tail, each wing's feathers, its body. */
const PLATES: readonly Plate[] = [
  ...[-1, 0, 1].flatMap((n): Plate[] => [
    [RED, 15 * n, -52, 7, 42, 0.28 * n, 9],
    [GOLD, 23 * n, -84, 6, 9, 0.28 * n, 9],
  ]),
  ...[-1, 1].flatMap((side) =>
    [0, 1, 2, 3].flatMap((n): Plate[] => [
      [RED, side * (62 - 13 * n), 26 - 15 * n, 40 - 5 * n, 10, side * (0.75 - 0.42 * n), 9],
      [FLAME, side * (46 - 10 * n), 17 - 11 * n, 30 - 4 * n, 8, side * (0.75 - 0.42 * n), 9],
    ]),
  ),
  [FLAME, 0, 0, 14, 30, 0, 12],
  [GOLD, 0, 4, 9, 22, 0, 12],
  [GOLD, 0, 40, 10, 11, 0, 12],
  [RED, 0, 58, 4, 12, 0, 3],
  [WHITE, 0, 40, 5, 6, 0, 9],
]

/** A phoenix (#2630) rises out of the lava lake ahead of the car, growing as it burns. */
export const rareSight: NightSight = {
  label: 'From the Ashes!',
  seconds: 3.5,
  visits: [{ from: 30.5, at: 33, side: 0, up: 0 }],
  radius: 60,
  build: () => plated(PLATES),
  pose(mesh, k) {
    mesh.position.set(40 * Math.sin(5 * k), 150 * k ** 0.4 - 60, 130 - 640 * k)
    mesh.rotation.z = -0.3 * Math.cos(5 * k)
    mesh.scale.setScalar(0.5 + 0.6 * k)
    mesh.scale.x *= 0.8 + 0.2 * Math.cos(30 * k)
  },
  call: (at) => sfx().kill(1, 'hiss', placeSound(at)),
  burst: nightBurst([RED, FLAME, GOLD], 'flutter', { shape: 'feather', size: 7, gravity: -30 }),
}
