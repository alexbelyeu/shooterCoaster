import * as THREE from 'three'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { NEON_GAIN } from './cityNeon'
import { GRID_UNIFORMS, gridLitGlsl } from './gridLights'
import { patchShader } from '../../shared/patchShader'

/** A car (#324): `trail` is how far its light rod reaches past each end, `streak` how far its lights reach along the wet road (#2357), `film` how high that lies. */
const CAR = { length: 16, width: 7.5, height: 5, trail: 18, streak: 60, film: 0.6, body: 0x16171f, head: 0xfff1d6, tail: 0xff1424 } as const

/** A box without its underside, which no one sees: it pays for the streak's triangles. */
function openBox(g: THREE.BoxGeometry): THREE.BufferGeometry {
  const index = Array.from(g.index!.array)
  index.splice(g.groups[3].start, g.groups[3].count)
  return g.setIndex(index)
}

/** One car, nose to +z: a dark body run through by a light rod, white ahead and red behind (a bare lamp was a speck from the ride), over its lights' streak on the wet road. Caller disposes. */
export function createCarGeometry(): THREE.BufferGeometry {
  const { length, width, height, trail, streak, film } = CAR
  const lights = (_x: number, _y: number, z: number) => (z > 0 ? CAR.head : CAR.tail)
  // Two segments along z, so each triangle lies wholly ahead of the middle or behind it
  const rod = openBox(new THREE.BoxGeometry(width - 1, 1.8, length + trail * 2, 1, 1, 2))
  return mergePainted([
    paintedAt(openBox(new THREE.BoxGeometry(width, height, length)), CAR.body, pose([0, height / 2, 0])),
    paintedAt(rod, lights, pose([0, height * 0.5, 0])),
    paintedAt(new THREE.PlaneGeometry(width * 1.4, streak * 2, 1, 2).rotateX(-Math.PI / 2), lights, pose([0, film, 0])),
  ])
}

// Grid Down (#1406): where the power is out the cars stand in the dark (`traffic.hot.ts`), headlights off and brake
// lights on. The headlight is the rod's white end (green high), the tail its red end (red high, green low).
const carVertexHead = /* glsl */ `
varying float vGridLit;
varying vec3 vStreak; // across and along the car, and 1 on the streak
${gridLitGlsl}
`
const carVertexBody = /* glsl */ `
vGridLit = gridLit(instanceMatrix[3].xz);
vStreak = vec3(position.xz / vec2(${(CAR.width * 0.7).toFixed(2)}, ${CAR.streak.toFixed(1)}), step(abs(position.y - ${CAR.film.toFixed(1)}), 0.01));
`
const carLights = /* glsl */ `
{
  float head = step(0.5, diffuseColor.g);
  float tail = step(0.5, diffuseColor.r) * (1.0 - head);
  diffuseColor.rgb *= mix(1.0, 1.0 - head + 0.8 * tail, 1.0 - vGridLit);
  // Fading out along the road and to its sides, gone with the headlights
  vec2 fade = 1.0 - abs(vStreak.xy);
  if (vStreak.z > 0.5) diffuseColor.a = 0.5 * fade.x * fade.y * fade.y * min(diffuseColor.r, 1.0);
}
`

/** The cars' unlit vertex colours, the lights burning past white as the neon does. Caller disposes. */
export function createCarMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true })
  material.color.setScalar(NEON_GAIN)
  patchShader(material, 'city-car-lights', GRID_UNIFORMS, {
    common: carVertexHead,
    begin_vertex: carVertexBody,
  }, {
    common: 'varying float vGridLit;\nvarying vec3 vStreak;',
    color_fragment: carLights,
  })
  return material
}
