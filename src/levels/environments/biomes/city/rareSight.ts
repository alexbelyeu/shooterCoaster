import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { plated, type Plate } from '../../shared/paintedParts'

const RIM = '#ff2fd6'
const SCALES = '#ff6a1f'
const PALE = '#fff3e6'

/** The koi from above, head up. */
const PLATES: readonly Plate[] = [
  [RIM, 0, -78, 44, 44, Math.PI / 2, 3],
  [RIM, 0, 8, 38, 68, Math.PI / 2, 3],
  [RIM, 0, 0, 32, 72, 0, 16],
  [PALE, 0, 0, 25, 64, 0, 16],
  [SCALES, 5, 38, 18, 18, 0, 9],
  [SCALES, -6, -18, 16, 22, 0, 9],
]

/** A neon koi as big as a blimp (#2561): on some rides it slips off its sign as the grid goes down and swims down the dark avenue ahead. */
export const rareSight: NightSight = {
  label: 'The Neon Koi!',
  seconds: 4.4,
  visits: [{ from: 26.6, at: 31, side: 0, up: 110 }],
  radius: 68,
  build: () => plated(PLATES),
  pose(mesh, k) {
    mesh.position.set(22 * Math.sin(12 * k), 0, 548 - 818 * k)
    mesh.rotation.set(-0.6, 0, -0.5 * Math.cos(12 * k))
  },
  call: (at) => sfx().kill(1, 'zap', placeSound(at)),
  burst: nightBurst([RIM, SCALES], 'shatter', { shape: 'confetti', size: 7 }),
}
