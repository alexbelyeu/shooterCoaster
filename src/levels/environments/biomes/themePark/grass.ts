import * as THREE from 'three'
import { smoothstep } from '@/utils/ease'

// The fair's lawn, shared by the title park's ground and level 1's terrain (#1192): soft patches of tone baked into
// one texture, never one flat green (per-pixel noise doubled the phone's frame time on the title, #454).

/** World units one texture tile covers: the title's ground plane. */
export const GRASS_TILE = 2400
const GRASS_TEXELS = 512

function lattice(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function valueNoise(x: number, y: number, cell: number, seed: number): number {
  const fx = x / cell
  const fy = y / cell
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const sx = (fx - ix) ** 2 * (3 - 2 * (fx - ix))
  const sy = (fy - iy) ** 2 * (3 - 2 * (fy - iy))
  const a = lattice(ix, iy, seed)
  const b = lattice(ix, iy + 1, seed)
  const top = a + (lattice(ix + 1, iy, seed) - a) * sx
  const bottom = b + (lattice(ix + 1, iy + 1, seed) - b) * sx
  return top + (bottom - top) * sy
}

const smooth = (a: number, b: number, x: number) => smoothstep((x - a) / (b - a))

/** sRGB RGBA texels of the grass: broad light and dark swathes, drier patches, a fine mottle. */
export function grassTexels(size: number): Uint8Array {
  const out = new Uint8Array(size * size * 4)
  const dark = [0x2a, 0x55, 0x1a]
  const light = [0x48, 0x75, 0x26]
  const dry = [0x76, 0x74, 0x34]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const broad = smooth(0.3, 0.7, valueNoise(x, y, 20, 1))
      const patches = 0.55 * smooth(0.55, 0.8, valueNoise(x, y, 6, 2))
      const fine = 0.9 + 0.2 * valueNoise(x, y, 1.5, 3)
      const o = (y * size + x) * 4
      for (let c = 0; c < 3; c++) {
        const grass = dark[c] + (light[c] - dark[c]) * broad
        out[o + c] = Math.round(Math.min(255, (grass + (dry[c] - grass) * patches) * fine))
      }
      out[o + 3] = 255
    }
  }
  return out
}

/** The lawn's texture; caller disposes. */
export function createGrassTexture(wrap: THREE.Wrapping = THREE.ClampToEdgeWrapping): THREE.DataTexture {
  const map = new THREE.DataTexture(grassTexels(GRASS_TEXELS), GRASS_TEXELS, GRASS_TEXELS)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.wrapS = map.wrapT = wrap
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

/** Mean linear colour of the texels, so the terrain's lawn varies around its own ramp colour, no darker or lighter overall. */
export function grassMean(texels: Uint8Array): THREE.Color {
  const sum = new THREE.Color(0, 0, 0)
  const c = new THREE.Color()
  let n = 0
  for (let o = 0; o < texels.length; o += 4 * 7) {
    sum.add(c.setRGB(texels[o] / 255, texels[o + 1] / 255, texels[o + 2] / 255, THREE.SRGBColorSpace))
    n++
  }
  return sum.multiplyScalar(1 / n)
}

/**
 * The title's patches, stronger under the level's grade and fog: at the title's strength they barely read in `level1.png` (#1278).
 * Only the light swathes and dry patches are stretched, capped so the dry patches' red can't run to a brown blotch; below the mean
 * the texture keeps its own tone, so the darkest swathes stay a dark green (stretching them too, `mix(1, ratio, k)`, went below
 * zero past k 1.5 and drew them black).
 */
export const LAWN_LIGHT_STRETCH = 3
export const LAWN_TONE_MAX = 2.5

/** One channel's lawn tone from its texel / mean ratio: the shader's formula, here so a test can pin its range. */
export const lawnTone = (ratio: number) => Math.min(LAWN_TONE_MAX, Math.max(ratio, 1 + (ratio - 1) * LAWN_LIGHT_STRETCH))

/** The title's mowing stripes, stronger for the same reason: at 0.14 they barely read in `level1.png`. */
const STRIPE_WIDTH = 14
const STRIPE_AMPLITUDE = 0.2
/** Mowing stripes stop at the park's boundary hedge (`planScatter`'s ring at 1100) and fade with distance before they alias. */
const STRIPE_RADIUS = 1050
const STRIPE_FADE: [number, number] = [220, 650]

/** Finer copies of the texture for tufts and blade grain (the one tile is 4.7 units a texel, #1738), faded before they shimmer. */
const LAWN_MID_TILE = 260
const LAWN_NEAR_TILE = 30
export const LAWN_MID_FADE: [number, number] = [350, 1100]
export const LAWN_NEAR_FADE: [number, number] = [60, 240]
export const LAWN_MID_STRENGTH = 0.45
export const LAWN_NEAR_STRENGTH = 0.6

/** The shader's formulas, so a test can pin them. */
export const lawnDetailFade = (distance: number, [near, far]: [number, number]) => 1 - smoothstep((distance - near) / (far - near))

export const lawnGrain = (lumaRatio: number, strength: number, fade: number) => 1 + (lumaRatio - 1) * strength * fade

/** On the linear vertex colour's g/r (greens 1.7-2.6, rock and cliffs under 1), broken by the tufts so edges aren't triangle edges. */
const LAWN_EDGE: [number, number] = [0.85, 1.6]
const LAWN_EDGE_BREAK = 0.9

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
  vec3 tone = min(vec3(${f(LAWN_TONE_MAX)}), max(ratio, 1.0 + (ratio - 1.0) * ${f(LAWN_LIGHT_STRETCH)}));
  tone *= (1.0 + (tuft - 1.0) * ${f(LAWN_MID_STRENGTH)} * ${fade(LAWN_MID_FADE)});
  tone *= (1.0 + (grain - 1.0) * ${f(LAWN_NEAR_STRENGTH)} * ${fade(LAWN_NEAR_FADE)});
  float stripe = smoothstep(-0.6, 0.6, sin(vLawnXZ.x * ${f(Math.PI / STRIPE_WIDTH)})) * 2.0 - 1.0;
  stripe *= ${f(STRIPE_AMPLITUDE)} * (1.0 - smoothstep(${f(STRIPE_FADE[0])}, ${f(STRIPE_FADE[1])}, dist));
  stripe *= 1.0 - smoothstep(${f(STRIPE_RADIUS - 100)}, ${f(STRIPE_RADIUS)}, length(vLawnXZ));
  diffuseColor.rgb *= mix(vec3(1.0), tone * (1.0 + stripe), lawn);
}
`

const inject = (source: string, chunk: string, extra: string) => source.replace(chunk, `${chunk}\n${extra}`)

/** Level 1's terrain: smooth-shaded and matte, unlike the other biomes, whose flat facets made the lawn read as blocks (#1728). */
export function createLawnTerrainMaterial(): THREE.MeshPhongMaterial {
  const map = createGrassTexture(THREE.MirroredRepeatWrapping)
  const mean = grassMean(map.image.data as Uint8Array)
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x000000 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLawn = { value: map }
    shader.uniforms.uLawnMean = { value: mean }
    shader.vertexShader = inject(inject(shader.vertexShader, '#include <common>', vertexHead), '#include <begin_vertex>', vertexBody)
    shader.fragmentShader = inject(inject(shader.fragmentShader, '#include <common>', fragmentHead), '#include <color_fragment>', fragmentBody)
  }
  material.customProgramCacheKey = () => 'park-lawn'
  material.addEventListener('dispose', () => map.dispose())
  return material
}
