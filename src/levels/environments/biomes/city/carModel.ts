import * as THREE from 'three'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { NEON_GAIN, openBox } from './cityNeon'
import { GRID_UNIFORMS, gridLitGlsl } from './gridLights'
import { patchShader } from '../../shared/patchShader'

/** A car (#324): `trail` is how far its light rod reaches past each end, `streak` how far its lights reach along the wet road (#2357), `film` how high that lies. */
/** A GLSL float. A method called on a constant object's field would keep the whole object in the build (#3328). */
const fixed = (n: number) => n.toFixed(1)
const CAR = { length: 16, width: 7.5, height: 5, trail: 18, streak: 60, film: 0.6, body: 0x16171f, head: 0xfff1d6, tail: 0xff1424 } as const

/** One car, nose to +z: a dark body run through by a light rod, white ahead and red behind (a bare lamp was a speck from the ride), over its lights' streak on the wet road. Caller disposes. */
export function createCarGeometry(): THREE.BufferGeometry {
  const lights = (_x: number, _y: number, z: number) => (z > 0 ? CAR.head : CAR.tail)
  // Two segments along z, so each triangle lies wholly ahead of the middle or behind it
  const rod = openBox(new THREE.BoxGeometry(CAR.width - 1, 1.8, CAR.length + CAR.trail * 2, 1, 1, 2))
  return mergePainted([
    paintedAt(openBox(new THREE.BoxGeometry(CAR.width, CAR.height, CAR.length)), CAR.body, pose([0, CAR.height / 2, 0])),
    paintedAt(rod, lights, pose([0, CAR.height * 0.5, 0])),
    paintedAt(new THREE.PlaneGeometry(CAR.width * 1.4, CAR.streak * 2, 1, 2).rotateX(-Math.PI / 2), lights, pose([0, CAR.film, 0])),
  ])
}

// Grid Down (#1406): where the power is out the cars stand in the dark (`traffic.hot.ts`), brake lights on and headlights
// dimmed, a river of them down the streets (#2945); off on the Sunrise Ride. The headlight is the rod's white end (green high), the tail its red end (red high, green low).
const carVertexHead = /* glsl */ `
varying float vGridLit;
varying vec3 vStreak; // across and along the car, and 1 on the streak
${gridLitGlsl}
`
const carVertexBody = /* glsl */ `
vGridLit = gridLit(instanceMatrix[3].xz);
vStreak = vec3(position.xz / vec2(${(CAR.width * 0.7).toFixed(2)}, ${fixed(CAR.streak)}), step(abs(position.y - ${fixed(CAR.film)}), 0.01));
`
const carLights = (sunrise: boolean) => /* glsl */ `
{
  float head = step(0.5, diffuseColor.g);
  float tail = step(0.5, diffuseColor.r) * (1.0 - head);
  diffuseColor.rgb *= mix(1.0 - ${sunrise ? '1.0' : '0.6'} * head + 0.8 * tail, 1.0, vGridLit);
  // Fading out along the road and to its sides, gone with the headlights
  vec2 fade = 1.0 - abs(vStreak.xy);
  if (vStreak.z > 0.5) diffuseColor.a = 0.5 * fade.x * fade.y * fade.y * min(diffuseColor.r, 1.0);
}
`

/** The cars' unlit vertex colours, the lights burning past white as the neon does. Caller disposes. */
export function createCarMaterial(sunrise: boolean): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true })
  material.color.setScalar(NEON_GAIN)
  patchShader(material, `city-car-${sunrise}`, GRID_UNIFORMS, {
    common: carVertexHead,
    begin_vertex: carVertexBody,
  }, {
    common: 'varying float vGridLit;\nvarying vec3 vStreak;',
    color_fragment: carLights(sunrise),
  })
  return material
}
