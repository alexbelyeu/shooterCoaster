import { placeSound, sfx } from '@/audio/sfx'
import { layer, polar } from '@/effects/deathStyles'
import { WHALE_RAM_DEATH_STYLE } from '@/effects/worldDeathStyles/ocean'
import type { NightSight } from '../../shared/nightSight'
import { mergePainted, paintedPolygon } from '../../shared/paintedParts'

/** The manta from above, nose toward -z: glowing wings swept up to their tips, the dark back over them, its two horns and its tail. */
const buildRay = () =>
  mergePainted([
    paintedPolygon(
      [0, 0, -34, 62, 24, 8, 0, 0, 30, 0, 0, -34, -62, 24, 8, 0, 0, 30, 4, 0, -30, 11, 0, -26, 9, 3, -48, -4, 0, -30, -11, 0, -26, -9, 3, -48, -2, 0, 26, 2, 0, 26, 0, 0, 110],
      '#7dffe6',
    ),
    paintedPolygon([0, 2, -28, 34, 16, 4, 0, 2, 24, 0, 2, -28, -34, 16, 4, 0, 2, 24], '#0b6f9c'),
  ])

/** A pool of light spreading over the sea from the hit. */
const ring = (p: number, jitter: () => number, v: { x: number; y: number; z: number }) => {
  polar(v, 0.3 + jitter(), p * 2.4)
  v.z = v.y
  v.y = 0.02
}

/** The giant ray (#2510): glides under the rails ahead of the car, the water lighting up round it where it is hit. */
export const nightSight: NightSight = {
  label: 'Light the Deep!',
  seconds: 3.4,
  visits: [
    { from: 24, at: 28, side: 0, up: -12 },
    { from: 29, at: 33.5, side: 0, up: -12 },
  ],
  radius: 44,
  build: buildRay,
  pose(mesh, k) {
    mesh.position.set(70 * Math.sin(5 * k - 2), 16 * Math.sin(Math.PI * k), 70 - 190 * k)
    mesh.rotation.set(0.7, 0, -0.3 * Math.cos(5 * k - 2))
    mesh.scale.y = 1 + 0.35 * Math.sin(k * 22)
  },
  sound: 'splash',
  call: (at) => sfx().whaleSong(placeSound(at)),
  burst: {
    ...WHALE_RAM_DEATH_STYLE,
    layers: [layer({ shape: 'mote', count: 48, colors: ['#7dffe6', '#38c8ff', '#ffffff'], glow: 2.2, speed: [30, 60], drag: 1.2, size: 5, hold: 0.6, form: ring })],
    flash: 8,
  },
}
