import * as THREE from 'three'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import { CLOUD } from './config'

// The cloud sea (#1172): Sky Harbour's floor, the terrain mesh drawn as billows of cloud far under the ride. Domain-warped
// fbm with a rotation per octave (the level-design skill's shader rules), lit from the low sun by the slope of the
// billows towards it, drifting slowly; the scene fog (its colour the sky's peach horizon) takes the far sea, so the
// mesh's edge never shows.

/** Game seconds, written by `Features.tsx` each frame: the billows drift with it. */
export const CLOUD_TIME = { value: 0 }

const sun = new THREE.Vector2(ATMOSPHERES.sky.sunDirection[0], ATMOSPHERES.sky.sunDirection[2]).normalize()

const vertexHead = /* glsl */ `
varying vec3 vCloudPos;
`

const vertexBody = /* glsl */ `
vCloudPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

const fragmentHead = /* glsl */ `
uniform float uCloudTime;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
varying vec3 vCloudPos;

float cloudHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float cloudNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), u.x),
    mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float cloudFbm(vec2 p) {
  const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * cloudNoise(p);
    p = turn * p * 2.03 + 3.7;
    amp *= 0.5;
  }
  return sum;
}

// Billow height 0..1 at world xz: two warps, the first feeding the second, drifting on the wind.
float billows(vec2 xz) {
  vec2 q = xz * 0.0016 + vec2(uCloudTime * 0.006, uCloudTime * 0.002);
  vec2 w = vec2(cloudFbm(q * 0.6), cloudFbm(q * 0.6 + vec2(5.2, 1.3)));
  return cloudFbm(q + 1.8 * w);
}
`

const fragmentBody = /* glsl */ `
{
  float h = billows(vCloudPos.xz);
  // The billow's slope towards the sun: lit where it rises towards it, in shade behind each crest
  float towards = billows(vCloudPos.xz + vec2(${sun.x.toFixed(4)}, ${sun.y.toFixed(4)}) * 70.0);
  float lit = clamp(0.55 + (towards - h) * 7.0, 0.0, 1.0);
  float puff = smoothstep(0.25, 0.7, h);
  // Detail fades to the average once a billow is a few px across, so the far sea never sparkles
  float near = 1.0 - smoothstep(0.004, 0.02, fwidth(vCloudPos.x) * 0.0016);
  float light = mix(0.7, 0.35 + 0.45 * puff + 0.35 * lit, near);
  diffuseColor.rgb = mix(uCloudShade, uCloudLit, clamp(light, 0.0, 1.0));
}
`

const inject = (source: string, chunk: string, extra: string) => source.replace(chunk, `${chunk}\n${extra}`)

/** Unlit (the billows carry their own light) under the scene fog; one program. */
export function createCloudSeaMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCloudTime = CLOUD_TIME
    shader.uniforms.uCloudLit = { value: new THREE.Color(CLOUD.lit) }
    shader.uniforms.uCloudShade = { value: new THREE.Color(CLOUD.shade) }
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', vertexHead)
    shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', vertexBody)
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', fragmentHead)
    shader.fragmentShader = inject(shader.fragmentShader, '#include <color_fragment>', fragmentBody)
  }
  material.customProgramCacheKey = () => 'sky-cloud-sea'
  return material
}
