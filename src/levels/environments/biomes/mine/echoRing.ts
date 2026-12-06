import * as THREE from 'three'
import { ECHO } from '@/combat/echo'

/**
 * Echo's rings (#1410): one instanced draw of a thin unit band, a slot per ping, each instance's colour its fade.
 * Additive over everything (no depth), so a ring reads as it sweeps over the dark rock. Shared for the run's life like
 * the enemies' assets; the mine world's `warmup` lists it so its instanced program compiles before the ride.
 */
export const ECHO_RING = new THREE.InstancedMesh(
  new THREE.RingGeometry(0.96, 1, 64),
  new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }),
  ECHO.pings,
)
ECHO_RING.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ECHO.pings * 3), 3)
ECHO_RING.frustumCulled = false
ECHO_RING.renderOrder = 10
