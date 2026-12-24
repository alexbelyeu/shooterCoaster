import * as THREE from 'three'
import { sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted } from '../../shared/paintedParts'

/** Firefly `i`'s place on the moth's outline, the butterfly curve, `s` across. */
const outline = (v: { x: number; y: number }, i: number, s: number) => {
  const a = i / 7.64
  const r = s * (Math.exp(Math.sin(a)) - 2 * Math.cos(4 * a))
  v.x = r * Math.cos(a)
  v.y = r * Math.sin(a)
}

/** A great moth made of fireflies (#2520): a hit scatters it into lights. */
export const nightSight: NightSight = {
  label: 'Lights Everywhere!',
  seconds: 3,
  visits: [
    { from: 5.6, at: 9.8, side: 0, up: 40 },
    { from: 15.9, at: 19.2, side: 0, up: 40 },
    { from: 29.4, at: 33, side: 0, up: 40 },
  ],
  radius: 45,
  build: () =>
    mergePainted(
      Array.from({ length: 96 }, (_, i) => {
        const v = { x: 0, y: 0 }
        outline(v, i, i < 48 ? 14 : 8)
        return painted(new THREE.OctahedronGeometry(2.6), i < 48 ? '#d4ff5c' : '#ffc84a', [v.x, v.y, 0])
      }),
    ),
  pose(mesh, k) {
    mesh.position.set(50 * Math.sin(4 * k - 2), 14 * Math.sin(9 * k), 0)
    mesh.scale.x = 0.7 + 0.3 * Math.cos(20 * k)
  },
  call: () => sfx().starChime(2),
  burst: nightBurst(['#d4ff5c', '#ffc84a'], 'flutter', { form: (p, _, v) => outline(v, p, 0.3) }),
}
