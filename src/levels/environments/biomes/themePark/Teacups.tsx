import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose } from '../../shared/paintedParts'
import { spinningRide } from '../../SwingRide'
import { PALETTE } from './parkSpec'

const SPIN_RAD_S = 0.5
const DECK_TOP = 1.2
const CUP_RING = 14
const CUP_HEIGHT = 3.6

function buildDeck(): THREE.BufferGeometry {
  return painted(new THREE.CylinderGeometry(24, 25, DECK_TOP, 24), '#d8d4cc', [0, DECK_TOP / 2, 0])
}

/** The turntable, the teapot at its hub and six cups on its rim, each with a rider: one mesh that spins. */
function buildTurntable(): THREE.BufferGeometry {
  const top = DECK_TOP + 0.8
  const parts = [
    painted(new THREE.CylinderGeometry(22, 22, 0.8, 24), '#ffd23f', [0, DECK_TOP + 0.4, 0]),
    painted(new THREE.SphereGeometry(5, 12, 8), '#f4efe6', [0, top + 4, 0]),
    painted(new THREE.ConeGeometry(2.6, 2.4, 10), '#ff44ff', [0, top + 9.6, 0]),
    painted(new THREE.ConeGeometry(1, 5, 6), '#f4efe6', [5.6, top + 5, 0], [0, 0, -0.9]),
  ]
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const x = Math.cos(a) * CUP_RING
    const z = Math.sin(a) * CUP_RING
    // The top cap reads as the cup's inside.
    const color = PALETTE[i]
    const cup = (_x: number, y: number) => (y > CUP_HEIGHT / 2 - 0.01 ? '#3a2a24' : color)
    parts.push(
      paintedAt(new THREE.CylinderGeometry(4.5, 3, CUP_HEIGHT, 12), cup, pose([x, top + CUP_HEIGHT / 2, z])),
      painted(new THREE.IcosahedronGeometry(0.9, 0), '#f0c8a0', [x, top + CUP_HEIGHT + 1, z]),
    )
  }
  return mergePainted(parts)
}

/** Spinning teacups beside level 1's swing ride (#1314). */
export default spinningRide(buildDeck, buildTurntable, SPIN_RAD_S)
