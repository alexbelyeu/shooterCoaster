import * as THREE from 'three'
import { mergePainted, painted } from '@/levels/environments/shared/paintedParts'

/** A coaster car in one merged geometry (vertex colours), its middle at the origin and its front toward +z. */
export interface CarLivery {
  body: string
  seat: string
}

/**
 * The car the title coaster and the Yeti Boards' train (#1385) draw: chassis, tub, stripe, two seat backs and, with
 * `riders`, four heads. `scale` is the track's `trackScale`, so the car sits right on the rails.
 */
export function buildCarGeometry({ body, seat }: CarLivery, scale: number, riders = true): THREE.BufferGeometry {
  const s = scale
  const parts = [
    painted(new THREE.BoxGeometry(3.6 * s, 0.6 * s, 4.4 * s), '#2a2a30', [0, 0.45 * s, 0]),
    painted(new THREE.BoxGeometry(3.4 * s, 1.3 * s, 5 * s), body, [0, 1.4 * s, 0]),
    painted(new THREE.BoxGeometry(3.5 * s, 0.25 * s, 5.05 * s), '#ffd23f', [0, 2.1 * s, 0]),
    painted(new THREE.BoxGeometry(3 * s, 1.1 * s, 0.35 * s), seat, [0, 2.6 * s, -0.2 * s]),
    painted(new THREE.BoxGeometry(3 * s, 1.1 * s, 0.35 * s), seat, [0, 2.6 * s, -2.3 * s]),
  ]
  if (riders) {
    const heads = ['#f0c8a0', '#8a5a3c', '#e8b48a', '#c68e5e']
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 === 0 ? -0.75 : 0.75) * s
      const z = (i < 2 ? 0.5 : -1.6) * s
      parts.push(painted(new THREE.IcosahedronGeometry(0.5 * s, 0), heads[i], [x, 2.75 * s, z]))
    }
  }
  return mergePainted(parts)
}
