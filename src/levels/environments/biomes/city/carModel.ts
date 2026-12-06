import * as THREE from 'three'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { NEON_GAIN } from './cityNeon'
import { addGridUniforms, gridLitGlsl } from './gridLights'

/** A car (#324): `trail` is how far its light rod reaches past each end. */
const CAR = { length: 16, width: 7.5, height: 5, trail: 18, body: 0x16171f, head: 0xfff1d6, tail: 0xff1424 } as const

/** One car, nose to +z: a dark body run through by a light rod, white ahead and red behind; a bare lamp was a speck from the ride. Caller disposes. */
export function createCarGeometry(): THREE.BufferGeometry {
  const { length, width, height, trail } = CAR
  // Two segments along z, so each triangle lies wholly ahead of the middle or behind it
  const rod = new THREE.BoxGeometry(width - 1, 1.8, length + trail * 2, 1, 1, 2)
  return mergePainted([
    paintedAt(new THREE.BoxGeometry(width, height, length), CAR.body, pose([0, height / 2, 0])),
    paintedAt(rod, (_x, _y, z) => (z > 0 ? CAR.head : CAR.tail), pose([0, height * 0.5, 0])),
  ])
}

// Grid Down (#1406): where the power is out the cars stand in the dark (`traffic.hot.ts`), headlights off and brake
// lights on. The headlight is the rod's white end (green high), the tail its red end (red high, green low).
const carVertexHead = /* glsl */ `
varying float vGridLit;
${gridLitGlsl}
`
const carLights = /* glsl */ `
{
  float head = step(0.5, diffuseColor.g);
  float tail = step(0.5, diffuseColor.r) * (1.0 - head);
  diffuseColor.rgb *= mix(1.0, 1.0 - head + 0.8 * tail, 1.0 - vGridLit);
}
`

/** The cars' unlit vertex colours, the lights burning past white as the neon does. Caller disposes. */
export function createCarMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true })
  material.color.setScalar(NEON_GAIN)
  material.onBeforeCompile = (shader) => {
    addGridUniforms(shader)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${carVertexHead}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGridLit = gridLit((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGridLit;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${carLights}`)
  }
  material.customProgramCacheKey = () => 'city-car-lights'
  return material
}
