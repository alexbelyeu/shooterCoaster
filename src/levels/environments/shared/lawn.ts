import * as THREE from 'three'
import { smoothstep } from '@/utils/ease'
import { createGrassTexture, GRASS_TILE, grassMean } from './grass'
import type { AtmosphereConfig } from '../atmosphere'
import { patchShader } from './patchShader'

// The lawn's shader on the grass texture (#1278, #1738), its own module so the worlds that draw it (level 1's terrain,
// Sky Harbour's island turf, #1839) share it without the title's startup chunk carrying it.

/**
 * The title's patches, stronger under the level's grade and fog: at the title's strength they barely read in `level1.png` (#1278).
 * Only the light swathes and dry patches are stretched, capped so the dry patches' red can't run to a brown blotch; below the mean
 * the swathes are held to a part of the texture's own depth, or they lie across the hills as dark smears (#2861).
 */
export const LAWN_LIGHT_STRETCH = 3
const LAWN_DARK_STRETCH = 0.4
export const LAWN_TONE_MAX = 2.5

/** One channel's lawn tone from its texel / mean ratio: the shader's formula, here so a test can pin its range. */
export const lawnTone = (ratio: number) => Math.min(LAWN_TONE_MAX, 1 + Math.max((ratio - 1) * LAWN_DARK_STRETCH, (ratio - 1) * LAWN_LIGHT_STRETCH))

/** The title's mowing stripes, stronger for the same reason: at 0.14 they barely read in `level1.png`. */
const STRIPE_WIDTH = 14
const STRIPE_AMPLITUDE = 0.2
/** Mowing stripes stop at the park's edge, short of its outer tents (`planScatter`) and fade with distance before they alias. */
const STRIPE_RADIUS = 1050
const STRIPE_FADE: [number, number] = [220, 650]

/** Finer copies of the texture for tufts and blade grain (the one tile is 4.7 units a texel, #1738), faded before they shimmer. */
const LAWN_MID_TILE = 260
const LAWN_NEAR_TILE = 30
export const LAWN_MID_FADE: [number, number] = [350, 1100]
export const LAWN_NEAR_FADE: [number, number] = [60, 240]
export const LAWN_MID_STRENGTH = 0.3
export const LAWN_NEAR_STRENGTH = 0.6

/** The shader's formulas, so a test can pin them. */
export const lawnDetailFade = (distance: number, [near, far]: [number, number]) => 1 - smoothstep((distance - near) / (far - near))

export const lawnGrain = (lumaRatio: number, strength: number, fade: number) => 1 + (lumaRatio - 1) * strength * fade

/** On the linear vertex colour's g/r (greens 1.7-2.6, rock and cliffs under 1), broken by the tufts so edges aren't triangle edges. */
const LAWN_EDGE: [number, number] = [0.85, 1.6]
const LAWN_EDGE_BREAK = 0.9

/** The sky's light on level 1's lawn, lifted so slopes facing away from the sun stay green, not near black (#2327); it scales the sky light, so a dark section stays dark. */
const LAWN_SKY_LIFT = 2
/** The Night Ride's lawn against the day's: the moonlit green it had before the day's ramp was brightened (#2327). */
const LAWN_NIGHT = 0.42

const f = (n: number) => n.toFixed(5)
const vertexHead = 'varying vec2 vLawnXZ;'
const vertexBody = 'vLawnXZ = (modelMatrix * vec4(transformed, 1.0)).xz;'
const fragmentHead = 'uniform sampler2D uLawn;\nuniform vec3 uLawnMean;\nvarying vec2 vLawnXZ;'
const LUMA = 'vec3(0.2126, 0.7152, 0.0722)'
const fade = ([near, far]: [number, number]) => `(1.0 - smoothstep(${f(near)}, ${f(far)}, dist))`
const fragmentBody = /* glsl */ `
{
  float dist = length(vViewPosition);
  float meanLuma = dot(uLawnMean, ${LUMA});
  float tuft = dot(texture2D(uLawn, vLawnXZ / ${f(LAWN_MID_TILE)}).rgb, ${LUMA}) / meanLuma;
  // Rotated so the grain's repeat never lines up with the tufts'.
  float grain = dot(texture2D(uLawn, mat2(0.8, 0.6, -0.6, 0.8) * vLawnXZ / ${f(LAWN_NEAR_TILE)}).rgb, ${LUMA}) / meanLuma;
  float lawn = smoothstep(${f(LAWN_EDGE[0])}, ${f(LAWN_EDGE[1])}, vColor.g / max(vColor.r, 0.001) + (tuft - 1.0) * ${f(LAWN_EDGE_BREAK)});
  vec3 ratio = texture2D(uLawn, vLawnXZ / ${f(GRASS_TILE)}).rgb / uLawnMean;
  vec3 tone = min(vec3(${f(LAWN_TONE_MAX)}), 1.0 + max((ratio - 1.0) * ${f(LAWN_DARK_STRETCH)}, (ratio - 1.0) * ${f(LAWN_LIGHT_STRETCH)}));
  tone *= (1.0 + (tuft - 1.0) * ${f(LAWN_MID_STRENGTH)} * ${fade(LAWN_MID_FADE)});
  tone *= (1.0 + (grain - 1.0) * ${f(LAWN_NEAR_STRENGTH)} * ${fade(LAWN_NEAR_FADE)});
#ifdef LAWN_STRIPES
  float stripe = smoothstep(-0.6, 0.6, sin(vLawnXZ.x * ${f(Math.PI / STRIPE_WIDTH)})) * 2.0 - 1.0;
  stripe *= ${f(STRIPE_AMPLITUDE)} * (1.0 - smoothstep(${f(STRIPE_FADE[0])}, ${f(STRIPE_FADE[1])}, dist));
  stripe *= 1.0 - smoothstep(${f(STRIPE_RADIUS - 100)}, ${f(STRIPE_RADIUS)}, length(vLawnXZ));
  tone *= 1.0 + stripe;
#endif
  diffuseColor.rgb *= mix(vec3(1.0), tone, lawn);
}
`

/** Level 1's terrain: smooth-shaded and matte, unlike the other biomes, whose flat facets made the lawn read as blocks (#1728). */
export function createLawnTerrainMaterial(atmosphere?: Pick<AtmosphereConfig, 'lampGlow'>) {
  const material = lawnMaterial(false)
  if (atmosphere?.lampGlow) material.color.setScalar(LAWN_NIGHT)
  return material
}
/** Sky Harbour's island turf (#1839): flat-shaded so its hummocks read by their facets, and unmown. */
export const createIslandTurfMaterial = () => lawnMaterial(true)

function lawnMaterial(island: boolean): THREE.MeshPhongMaterial {
  const map = createGrassTexture(THREE.MirroredRepeatWrapping)
  const mean = grassMean(map.image.data as Uint8Array)
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x000000, flatShading: island })
  // Mown stripes on level 1's lawn alone
  if (!island) material.defines = { LAWN_STRIPES: '' }
  patchShader(material, island ? 'island-lawn' : 'park-lawn', { uLawn: { value: map }, uLawnMean: { value: mean } }, {
    common: vertexHead,
    begin_vertex: vertexBody,
  }, {
    common: fragmentHead,
    color_fragment: fragmentBody,
    lights_fragment_end: island ? '' : `reflectedLight.indirectDiffuse *= ${f(LAWN_SKY_LIFT)};`,
  })
  material.addEventListener('dispose', () => map.dispose())
  return material
}
