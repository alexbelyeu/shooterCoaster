import * as THREE from 'three'
import { ECHO } from '@/combat/echo'

/** A soft round falloff, white, its alpha (1 - r²)² to the edge: built from numbers, so no canvas at import. */
function falloffTexture(size = 32): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1
      const dy = (y + 0.5) / size * 2 - 1
      const i = (y * size + x) * 4
      data[i] = data[i + 1] = data[i + 2] = 255
      data[i + 3] = Math.round(255 * Math.max(0, 1 - (dx * dx + dy * dy)) ** 2)
    }
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

/**
 * Echo's flares (#1756, in place of #1410's rings): one instanced draw of a soft round glow, a slot per ping, each
 * instance's colour its warm fade. Additive and depth-tested, so a flare lights the rock where the shot landed and a
 * beam in front still hides it; no fog, so it shows down the dark drift. Shared for the run's life like the enemies'
 * assets; the mine world's `warmup` lists it so its instanced program compiles before the ride.
 */
export const ECHO_FLARE = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: falloffTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }),
  ECHO.pings,
)
ECHO_FLARE.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ECHO.pings * 3), 3)
ECHO_FLARE.frustumCulled = false
ECHO_FLARE.renderOrder = 10
