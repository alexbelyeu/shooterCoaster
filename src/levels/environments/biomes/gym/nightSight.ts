import * as THREE from 'three'
import { sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, paintedAt, painted } from '../../shared/paintedParts'

const LIGHTS = ['#ff4fb8', '#4fd8ff', '#ffe04f', '#7dff6a', '#a06bff']
const FACETS = ['#ffffff', '#c4d4ff', '#8c9cd8', ...LIGHTS]

/** A mirror ball (#2520) let down over the rails and drawn off ahead of the car: a hit sends the disco lights round the gym. */
export const nightSight: NightSight = {
  label: 'Disco Night!',
  seconds: 2.4,
  visits: [
    { from: 12.7, at: 15.6, side: 0, up: 30 },
    { from: 19, at: 21.8, side: 0, up: 40 },
  ],
  radius: 40,
  build: () =>
    mergePainted([
      paintedAt(new THREE.IcosahedronGeometry(24, 2), (x, y, z) => FACETS[Math.abs(Math.round(x * 3 + y * 5 + z * 7)) % FACETS.length], new THREE.Matrix4()),
      painted(new THREE.CylinderGeometry(6, 9, 8, 8), '#ffd980', [0, 26, 0]),
      painted(new THREE.CylinderGeometry(1, 1, 300, 4), '#ffd980', [0, 176, 0]),
    ]),
  pose(mesh, k) {
    mesh.scale.setScalar(1.5)
    mesh.position.set(0, 70 * (1 - k) ** 3, 170 * (1 - k))
    mesh.rotation.y = 2 * k
  },
  call: () => sfx().trackSwitch(),
  burst: nightBurst(LIGHTS, 'shatter', { swirl: 1.2 }),
}
