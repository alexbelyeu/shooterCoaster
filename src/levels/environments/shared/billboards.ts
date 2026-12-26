import * as THREE from 'three'
import { geometryOf } from './paintedParts'

/** One upright quad that turns to the camera about y only: a mist bank, a smoke puff. */
export interface Billboard {
  x: number
  y: number
  z: number
  halfWidth: number
  halfHeight: number
}

/** One quad per billboard, every corner at its centre: the vertex shader spreads them, so the caller sets the bounds. */
export function billboardGeometry(boards: readonly Billboard[], seed = 0): THREE.BufferGeometry {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  const each = (at: (b: Billboard, corner: number[], i: number) => number[]) =>
    boards.flatMap((b, i) => corners.flatMap((c) => at(b, c, i)))
  const geo = geometryOf(
    {
      position: each((b) => [b.x, b.y, b.z]),
      aCorner: each((_b, c) => c),
      aHalfSize: each((b) => [b.halfWidth, b.halfHeight]),
      aSeed: each((_b, _c, i) => [(i * 0.618 + seed) % 1]),
    },
    { aCorner: 2, aHalfSize: 2, aSeed: 1 },
  )
  geo.setIndex(boards.flatMap((_b, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)))
  return geo
}

const billboardPars = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vCorner;
  varying float vSeed;
`

/** The material for `billboardGeometry`; `vertexPars` / `vertexMain` pass a varying more to `fragment`. Drive `uTime`. */
export function createBillboardMaterial(
  vertexPars: string,
  vertexMain: string,
  fragment: string,
  opacity: number,
  uniforms: Record<string, THREE.IUniform>,
  defines?: Record<string, number>,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec2 aCorner;
  attribute vec2 aHalfSize;
  attribute float aSeed;
  varying vec2 vCorner;
  varying float vSeed;
  ${vertexPars}
  void main() {
    vec3 center = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 toCam = cameraPosition - center;
    vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-5, 0.0, 0.0));
    vec3 world = center + right * aCorner.x * aHalfSize.x + vec3(0.0, aCorner.y * aHalfSize.y, 0.0);
    vec4 mvPosition = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    vCorner = aCorner;
    vSeed = aSeed;
    ${vertexMain}
    #include <fog_vertex>
  }
`,
    fragmentShader: billboardPars + fragment,
    defines,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uOpacity: { value: opacity }, ...uniforms }]),
    transparent: true,
    depthWrite: false,
    fog: true,
  })
}
