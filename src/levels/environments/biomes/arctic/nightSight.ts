import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, strand } from '../../shared/paintedParts'

const COLORS = ['#ff5fc8', '#b48cff']

/** Point `n` up the streamer's winding: its lower band's are even, its upper one's odd. */
const wound = (n: number) => new THREE.Vector3().setFromCylindricalCoords(26, n * 0.2, n * 3 + (n % 2) * 9 - 74)

/** A ribbon of the aurora come loose (#2520): it winds down out of the sky, and a hit cuts it into falling light. */
export const nightSight: NightSight = {
  label: 'Ribbon Cut!',
  seconds: 3,
  visits: [
    { from: 9.4, at: 12.6, side: 0, up: 60 },
    { from: 26, at: 30, side: 0, up: 50 },
  ],
  radius: 45,
  build: () =>
    mergePainted(
      Array.from({ length: 48 }, (_, i) => strand(wound(i), wound(i + 2), 6, COLORS[i & 1], 4, 1)),
    ),
  pose(mesh, k) {
    mesh.position.set(20 * Math.sin(5 * k), 90 - 130 * k, 0)
    mesh.rotation.y = 9 * k
  },
  call: (at) => sfx().kill(1, 'flutter', placeSound(at)),
  burst: nightBurst(COLORS, 'shatter', { shape: 'confetti', gravity: 12 }),
}
