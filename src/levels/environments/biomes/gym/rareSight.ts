import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, paintedPolygon } from '../../shared/paintedParts'

const PAPER = '#ffffff'
const SHADE = '#a9dcff'
const STRIPE = '#ff2f8e'

/** A paper aeroplane the size of a van (#2624), swooping down the hall ahead of the car. */
export const rareSight: NightSight = {
  label: 'Return to Sender!',
  seconds: 3.2, // gone by 18.1 s, when the next hall's climbers come into view
  visits: [{ from: 14.9, at: 16.5, side: 0, up: 8 }],
  radius: 42,
  // Nose away from the rider: a wing either side of the fold, its stripe, and the fold under them.
  build: () =>
    mergePainted([
      paintedPolygon([0, 0, -52, -40, 6, 34, -5, 0, 34], PAPER),
      paintedPolygon([0, 0, -52, 5, 0, 34, 40, 6, 34], SHADE),
      paintedPolygon([0, 0, -52, -40, 6, 34, -27, 4.5, 34, 0, 0, -52, 27, 4.5, 34, 40, 6, 34], STRIPE),
      paintedPolygon([0, 0, -52, -5, 0, 34, 0, -18, 30, 0, 0, -52, 0, -18, 30, 5, 0, 34], '#5f8fc4'),
    ]),
  pose(mesh, k) {
    mesh.position.set(150 - 890 * Math.hypot(k - 0.34, 0.05), 16 * Math.sin(18 * k), 975 * (k - 0.81) ** 2 - 400)
    mesh.rotation.set(0.7 - 0.4 * Math.sin(18 * k), -0.6 * Math.cos(9 * k), -0.7 * Math.cos(9 * k))
  },
  call: (at) => sfx().kill(1, 'flutter', placeSound(at)),
  burst: nightBurst([PAPER, SHADE, STRIPE], 'flutter', { shape: 'confetti', size: 8, swirl: 1.5 }),
}
