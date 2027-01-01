import * as THREE from 'three'
import { ATMOSPHERES, type AtmosphereConfig } from '@/levels/environments/atmosphere'
import { valueNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'
import { DARKNESS } from '@/track/darkSection.hot'
import { CLOUD, CLOUD_Y, GOLD_CLOUD } from './config'
import { EDGE, EDGE_FRAY, PARTING } from './cloudParting'
import { DUSK } from '../../shared/dusk'
import { CLOUD_TIME, withBeams } from './beams'
import { patchShader } from '../../shared/patchShader'

// The cloud sea (#1172): Sky Harbour's floor, the terrain mesh drawn as billows of cloud far under the ride. Domain-warped
// fbm with a rotation per octave (the level-design skill's shader rules), lit from the low sun by the slope of the
// billows towards it (the moon's, from the same quarter, on a Night Ride), drifting slowly; the scene fog (its colour the sky's peach horizon) takes the far sea, so the
// mesh's edge never shows. From the jump's landing the clouds part (#1400): the shader cuts a hole by `CLOUD_HOLE`, its
// edge `cloudParting.ts` `holeEdge`, a uniform from the first frame (radius 0), so the tear compiles nothing mid-run.
// The dive into the storm (#2207): finer billows near the rider, so the sea rushing up reads as cloud, not a flat sheet,
// and as the storm closes in (`DARKNESS`) the sea turns the storm's colours and, close to the rider, tears into wisps.

/** A GLSL float. A method called on a constant object's field would keep the whole object in the build (#3328). */
const fixed = (n: number) => n.toFixed(1)
/** The hole torn in it (#1400): its mean radius, written by `PartingClouds` each frame from the ride (`cloudParting.ts`), 0 while it is whole. */
export const CLOUD_HOLE = { value: 0 }

/** The sea under the moon (#1296): silver-blue where a billow rises towards it, deep blue in its shade. */
export const NIGHT_CLOUD = { lit: 0x7c8cbc, shade: 0x1e2648 } as const

const heading = ([x, , z]: readonly number[]) => new THREE.Vector2(x, z).normalize()
const sun = heading(ATMOSPHERES.sky.sunDirection)
const goldSun = heading(ATMOSPHERES.sky.dusk!.sunDirection)
const vec2 = (v: THREE.Vector2, scale = 1) => `vec2(${(v.x * scale).toFixed(4)}, ${(v.y * scale).toFixed(4)})`
/** The torn band past the hole's edge, as a share of its radius. */
const RIM = 0.1
const edgeTerms = EDGE.map(([f, share, phase]) => ` + ${share.toFixed(3)} * cos(${f.toFixed(1)} * a + ${phase.toFixed(2)})`).join('')

const vertexHead = /* glsl */ `
varying vec3 vCloudPos;
`

// The floor rises to Harbour Island's turf under it (`skyLayout.ts` `skyFloor`): the sea stays flat beneath, hidden by its keel
const vertexBody = /* glsl */ `
transformed.y = min(transformed.y, ${CLOUD_Y.toFixed(1)});
vCloudPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

/** Value noise in four octaves, 0..1: the cloud sea's billows and the storm's masses (`stormVeil.ts`). */
export const cloudFbmGlsl = /* glsl */ `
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
`

const fragmentHead = /* glsl */ `
uniform float uCloudTime;
uniform float uHoleRadius;
uniform float uDark;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec3 uGoldLit;
uniform vec3 uGoldShade;
uniform float uGold;
varying vec3 vCloudPos;

${cloudFbmGlsl}

// Billow height 0..1 at world xz: two warps, the first feeding the second, drifting on the wind.
float billows(vec2 xz) {
  vec2 q = xz * 0.0016 + vec2(uCloudTime * 0.006, uCloudTime * 0.002);
  vec2 w = vec2(cloudFbm(q * 0.6), cloudFbm(q * 0.6 + vec2(5.2, 1.3)));
  return cloudFbm(q + 1.8 * w);
}

// The torn edge's radius in direction dir from the hole's centre: \`cloudParting.ts\` \`holeEdge\`, frayed finer by noise
float holeEdge(vec2 dir) {
  float a = atan(dir.y, dir.x);
  float k = 1.0${edgeTerms};
  return uHoleRadius * (k + ${EDGE_FRAY.toFixed(2)} * (2.0 * vnoise(dir * 60.0) - 1.0));
}
`

// Inside the hole nothing is drawn; past its edge a band (`RIM` of the radius) is torn into wisps streaming outward,
// fewer towards the edge, lit gold where the hole's far wall faces the sun and lavender where it faces away.
const holeBody = /* glsl */ `
float rimLight = 0.0;
float rimShade = 0.0;
if (uHoleRadius > 0.0) {
  vec2 off = vCloudPos.xz - vec2(${fixed(PARTING.x)}, ${fixed(PARTING.z)});
  float d = length(off);
  vec2 dir = off / max(d, 1.0);
  float edge = holeEdge(dir);
  if (d < edge) discard;
  float k = 1.0 - clamp((d - edge) / (uHoleRadius * ${RIM.toFixed(2)}), 0.0, 1.0);
  float wisp = 0.6 * vnoise(dir * 24.0 + vec2(0.0, (d - uCloudTime * 30.0) * 0.004)) + 0.4 * vnoise(dir * 70.0 + vec2((d - uCloudTime * 45.0) * 0.01, 0.0));
  if (wisp < k * k * 0.95) discard;
  float facing = dot(-dir, ${vec2(sun)});
  rimLight = k * clamp(0.4 + facing, 0.0, 1.0);
  rimShade = k * clamp(-facing, 0.0, 1.0) * 0.5;
}
`

const fragmentBody = /* glsl */ `
{
  vec3 litTop = mix(uCloudLit, uGoldLit, uGold);
  vec3 shadeTop = mix(uCloudShade, uGoldShade, uGold);
  ${holeBody}
  float h = billows(vCloudPos.xz);
  // The billow's slope towards the sun: lit where it rises towards it, in shade behind each crest (longer shadows under the gold sun)
  float towards = billows(vCloudPos.xz + mix(${vec2(sun, 70)}, ${vec2(goldSun, 170)}, uGold));
  float lit = clamp(0.55 + (towards - h) * 7.0, 0.0, 1.0);
  float puff = smoothstep(0.25, 0.7, h);
  // Detail fades to the average once a billow is a few px across, so the far sea never sparkles
  float near = 1.0 - smoothstep(0.004, 0.02, fwidth(vCloudPos.x) * 0.0016);
  float fine = cloudFbm(vCloudPos.xz * 0.012 + uCloudTime * 0.06);
  // The near sea tears into wisps in the last of the dive, streaming past the rider
  float cam = distance(vCloudPos, cameraPosition);
  if (fine < uDark * (0.8 - smoothstep(60.0, 300.0, cam))) discard;
  float light = mix(0.7, 0.35 + 0.45 * puff + 0.35 * lit - 0.2 * uGold, near);
  // Finer billows close up shade the lit tops, so the sea rushing up has a texture
  diffuseColor.rgb = mix(shadeTop, litTop, clamp(light - (0.6 - fine) * (1.0 - smoothstep(0.02, 0.1, fwidth(vCloudPos.x) * 0.012)), 0.0, 1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, litTop * 1.15, rimLight * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, shadeTop, rimShade);
  // Into the storm veil's colours, fully inside its radius (stormVeil.ts STORM_VEIL_RADIUS), so the sea nearer than it is no pale disc
  diffuseColor.rgb = mix(diffuseColor.rgb, fogColor * (0.4 + h), uDark * min(cam / 700.0, 1.0));
}
`

/**
 * Unlit (the billows carry their own light) under the scene fog; one program, day or night. Painted for the run's atmosphere:
 * `NIGHT_CLOUD` on a Night Ride (its `lampGlow`), the dawn's `CLOUD` by day, `GOLD_CLOUD` from its dusk on (#2622).
 */
export function createCloudSeaMaterial(atmosphere: AtmosphereConfig): THREE.MeshBasicMaterial {
  const look = (atmosphere.lampGlow ?? 0) > 0 ? NIGHT_CLOUD : CLOUD
  const lit = { value: new THREE.Color(look.lit) }
  const shade = { value: new THREE.Color(look.shade) }
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff })
  return withBeams(patchShader(material, 'sky-cloud-sea', { uCloudTime: CLOUD_TIME, uHoleRadius: CLOUD_HOLE, uDark: DARKNESS, uCloudLit: lit, uCloudShade: shade, uGoldLit: { value: new THREE.Color(GOLD_CLOUD.lit) }, uGoldShade: { value: new THREE.Color(GOLD_CLOUD.shade) }, uGold: atmosphere.dusk ? DUSK : { value: 0 } }, {
    common: vertexHead,
    begin_vertex: vertexBody,
  }, {
    common: fragmentHead,
    color_fragment: fragmentBody,
  }), { at: 'vCloudPos' })
}
