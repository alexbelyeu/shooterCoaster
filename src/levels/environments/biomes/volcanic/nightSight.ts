import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { polar } from '@/effects/deathStyles'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted } from '../../shared/paintedParts'

/** A smoke ring of blue fire the volcano blows (#2520): it climbs and widens ahead of the car, and a hit throws it open. */
export const nightSight: NightSight = {
  label: 'Ring of Fire!',
  seconds: 3,
  visits: [
    { from: 6, at: 10.6, side: 0, up: 40 },
    { from: 29, at: 33, side: 0, up: 40 },
  ],
  radius: 50,
  build: () =>
    mergePainted([
      painted(new THREE.TorusGeometry(40, 8, 5, 20), '#1f6dff'),
      painted(new THREE.TorusGeometry(40, 5, 5, 20), '#b8f4ff', [0, 0, 5]),
    ]),
  pose(mesh, k) {
    mesh.position.y = 100 * k - 20
    mesh.scale.setScalar(0.4 + 0.8 * k)
    mesh.rotation.set(0.3 * Math.sin(9 * k), 0, 3 * k)
  },
  call: (at) => sfx().kill(1, 'hiss', placeSound(at)),
  burst: nightBurst(['#4d9dff', '#b8f4ff'], 'hiss', { speed: [60, 80], form: (p, _, v) => polar(v, 1, p / 7.64) }),
}
