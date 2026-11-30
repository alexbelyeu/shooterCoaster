import * as THREE from 'three'

// Sky Harbour's waterfalls (#1172): a sheet of white water falling off an island's edge into the cloud sea, streaks
// running down it (two warped noise layers, so it never bands), thinning to spray as it falls.

const vertexHead = /* glsl */ `
varying vec2 vFallUv;
`
const vertexBody = /* glsl */ `
vFallUv = uv;
`

const fragmentHead = /* glsl */ `
uniform float uFallTime;
varying vec2 vFallUv;

float fallHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float fallNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(fallHash(i), fallHash(i + vec2(1.0, 0.0)), u.x),
    mix(fallHash(i + vec2(0.0, 1.0)), fallHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
`

const fragmentBody = /* glsl */ `
{
  // uv.y is 1 at the lip, 0 at the cloud sea; streaks run down, warped sideways
  float down = 1.0 - vFallUv.y;
  float warp = fallNoise(vec2(vFallUv.x * 3.0, down * 4.0 - uFallTime * 0.4));
  vec2 q = vec2(vFallUv.x * 9.0 + warp * 1.5, down * 6.0 - uFallTime * 1.6);
  float streak = 0.55 * fallNoise(q) + 0.45 * fallNoise(mat2(0.8, 0.6, -0.6, 0.8) * q * 2.1 + 4.1);
  float edge = smoothstep(0.0, 0.18, vFallUv.x) * smoothstep(1.0, 0.82, vFallUv.x);
  // Spreads and thins to spray on the way down, gone into the cloud
  float body = edge * (1.0 - smoothstep(0.35, 1.0, down)) * smoothstep(0.0, 0.03, down + 0.01);
  diffuseColor.rgb = mix(vec3(0.62, 0.78, 0.88), vec3(1.0), smoothstep(0.35, 0.75, streak));
  diffuseColor.a *= body * (0.55 + 0.45 * streak);
}
`

const inject = (source: string, chunk: string, extra: string) => source.replace(chunk, `${chunk}\n${extra}`)

/** One program for every fall; `userData.time` (game seconds) runs the streaks. */
export function createFallMaterial(): THREE.MeshBasicMaterial {
  const time = { value: 0 }
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  material.userData.time = time
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFallTime = time
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', vertexHead)
    shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', vertexBody)
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', fragmentHead)
    shader.fragmentShader = inject(shader.fragmentShader, '#include <color_fragment>', fragmentBody)
  }
  material.customProgramCacheKey = () => 'sky-waterfall'
  return material
}
