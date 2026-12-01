import * as THREE from 'three'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import { valueNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'
import { CLOUD, CLOUD_Y } from './config'

// The cloud sea (#1172): Sky Harbour's floor, the terrain mesh drawn as billows of cloud far under the ride. Domain-warped
// fbm with a rotation per octave (the level-design skill's shader rules), lit from the low sun by the slope of the
// billows towards it (the moon's, from the same quarter, on a Night Ride), drifting slowly; the scene fog (its colour the sky's peach horizon) takes the far sea, so the
// mesh's edge never shows.

/** Game seconds, written by `Features.tsx` each frame: the billows drift with it. */
export const CLOUD_TIME = { value: 0 }

/** The billows' sunlit and shaded colours, shared by every cloud sea material: `Features.tsx` sets them for the run (`setCloudSeaLook`). */
const CLOUD_LIT = { value: new THREE.Color(CLOUD.lit) }
const CLOUD_SHADE = { value: new THREE.Color(CLOUD.shade) }

/** The sea under the moon (#1296): silver-blue where a billow rises towards it, deep blue in its shade. */
export const NIGHT_CLOUD = { lit: 0x7c8cbc, shade: 0x1e2648 } as const

/** Paints the sea for a run: `NIGHT_CLOUD` on a Night Ride, the dawn's `CLOUD` by day. */
export function setCloudSeaLook(night: boolean): void {
  const look = night ? NIGHT_CLOUD : CLOUD
  CLOUD_LIT.value.setHex(look.lit)
  CLOUD_SHADE.value.setHex(look.shade)
}

const sun = new THREE.Vector2(ATMOSPHERES.sky.sunDirection[0], ATMOSPHERES.sky.sunDirection[2]).normalize()

const vertexHead = /* glsl */ `
varying vec3 vCloudPos;
`

// The floor rises to Harbour Island's turf under it (`skyLayout.ts` `skyFloor`): the sea stays flat beneath, hidden by its keel
const vertexBody = /* glsl */ `
transformed.y = min(transformed.y, ${CLOUD_Y.toFixed(1)});
vCloudPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

const fragmentHead = /* glsl */ `
uniform float uCloudTime;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
varying vec3 vCloudPos;

${valueNoiseGlsl}

float cloudFbm(vec2 p) {
  const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * vnoise(p);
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
    shader.uniforms.uCloudLit = CLOUD_LIT
    shader.uniforms.uCloudShade = CLOUD_SHADE
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', vertexHead)
    shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', vertexBody)
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', fragmentHead)
    shader.fragmentShader = inject(shader.fragmentShader, '#include <color_fragment>', fragmentBody)
  }
  material.customProgramCacheKey = () => 'sky-cloud-sea'
  return material
}
