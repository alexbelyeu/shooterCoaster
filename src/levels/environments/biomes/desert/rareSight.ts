import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { plated, type Plate } from '../../shared/paintedParts'

const SAND = '#ffd98a'
const CAMEL = '#a8481c'
const PINK = '#ff2f8e'
const TEAL = '#12c4b0'

/** A mirage (#2630): a camel caravan walking upside down in the sky, always as far off as it was. */
export const rareSight: NightSight = {
  label: 'It Was Real!',
  seconds: 3.2,
  visits: [{ from: 7.5, at: 9, side: 0, up: 0 }],
  radius: 85,
  // The right way up: `pose` turns it over.
  build: () =>
    plated([
      [SAND, 0, -42, 125, 16, 0, 18],
      ...[PINK, TEAL, PINK].flatMap((rug, i): Plate[] => {
        const x = 68 * i - 68
        return [
          ...[-15, -9, 9, 15].map((leg): Plate => [CAMEL, x + leg, -22, 3, 20, 0, 4]),
          [CAMEL, x, 0, 21, 10, 0, 12],
          [CAMEL, x + 24, 10, 5, 16, -0.5, 8],
          [CAMEL, x + 34, 22, 9, 5, -0.2, 8],
          [CAMEL, x, 10, 9, 13, 0, 9],
          [rug, x, 5, 12, 10, 0, 4],
        ]
      }),
    ]),
  pose(mesh, k) {
    mesh.position.set(20 * k - 65, 185 * k + 170, -290 * k - 110)
    mesh.rotation.z = Math.PI + 0.05 * Math.sin(25 * k)
    mesh.scale.set(1.25, 1.35 + 0.15 * Math.sin(40 * k), 1)
  },
  call: (at) => sfx().kill(1, 'hiss', placeSound(at)),
  burst: nightBurst([SAND, PINK, TEAL], 'chalk', { shape: 'confetti', size: 7 }),
}
