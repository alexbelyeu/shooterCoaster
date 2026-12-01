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

/** Linear colour of the texel at byte offset `o`. */
function texelLinear(texels: Uint8Array, o: number, out: THREE.Color): THREE.Color {
  return out.setRGB(texels[o] / 255, texels[o + 1] / 255, texels[o + 2] / 255, THREE.SRGBColorSpace)
}

/** Mean linear colour of the texels, so the terrain's lawn varies around its own ramp colour, no darker or lighter overall. */
export function grassMean(texels: Uint8Array): THREE.Color {
  const sum = new THREE.Color(0, 0, 0)
  const c = new THREE.Color()
  let n = 0
  for (let o = 0; o < texels.length; o += 4 * 7) {
    sum.add(texelLinear(texels, o, c))
    n++
  }
  return sum.multiplyScalar(1 / n)
}

/**
 * The title's patches, stronger under the level's grade and fog: at the title's strength they barely read in `level1.png` (#1278).
 * Contrast is a power of the texel's ratio to the mean, never a linear stretch (`mix(1, ratio, k)` went below zero on the darkest
 * swathes past k 1.5 and drew them black), capped so the dry patches' red can't run to a brown blotch, and lifted onto a floor
 * so the darkest swathes stay a dark green.
 */
export const LAWN_CONTRAST = 3
export const LAWN_TONE_MAX = 3
export const LAWN_TONE_FLOOR = 0.2

/** One channel's lawn tone from its texel / mean ratio: the shader's formula, here so a test can pin its range. */
export const lawnTone = (ratio: number) =>
  LAWN_TONE_FLOOR + (1 - LAWN_TONE_FLOOR) * Math.min(LAWN_TONE_MAX, Math.max(ratio, 0) ** LAWN_CONTRAST)

/** 1 / the mean luminance of `lawnTone` over the texels: the power lifts the mean, this keeps the lawn's brightness its ramp's. */
export function lawnToneGain(texels: Uint8Array, mean: THREE.Color): number {
  const c = new THREE.Color()
  let sum = 0
  let n = 0
  for (let o = 0; o < texels.length; o += 4 * 7) {
    texelLinear(texels, o, c)
    sum += 0.2126 * lawnTone(c.r / mean.r) + 0.7152 * lawnTone(c.g / mean.g) + 0.0722 * lawnTone(c.b / mean.b)
    n++
  }
  return n / sum
}

const STRIPE_WIDTH = 14
const STRIPE_AMPLITUDE = 0.24
/** Mowing stripes stop at the park's boundary hedge (`planScatter`'s ring at 1100) and fade with distance before they alias. */
const STRIPE_RADIUS = 1050
const STRIPE_FADE: [number, number] = [220, 650]

const f = (n: number) => n.toFixed(5)
const vertexHead = 'varying vec2 vLawnXZ;'
const vertexBody = 'vLawnXZ = (modelMatrix * vec4(transformed, 1.0)).xz;'
const fragmentHead = 'uniform sampler2D uLawn;\nuniform vec3 uLawnMean;\nuniform float uLawnGain;\nvarying vec2 vLawnXZ;'
// Linear vertex colours: the ramp's greens have g/r 1.7-2.6, its brown and grey rock and the cliffs under 1.
const fragmentBody = /* glsl */ `
{
  float lawn = smoothstep(0.95, 1.4, vColor.g / max(vColor.r, 0.001));
  vec3 tone = min(pow(texture2D(uLawn, vLawnXZ / ${f(GRASS_TILE)}).rgb / uLawnMean, vec3(${f(LAWN_CONTRAST)})), vec3(${f(LAWN_TONE_MAX)}));
  tone = (${f(LAWN_TONE_FLOOR)} + ${f(1 - LAWN_TONE_FLOOR)} * tone) * uLawnGain;
  float stripe = smoothstep(-0.3, 0.3, sin(vLawnXZ.x * ${f(Math.PI / STRIPE_WIDTH)})) * 2.0 - 1.0;
  stripe *= ${f(STRIPE_AMPLITUDE)} * (1.0 - smoothstep(${f(STRIPE_FADE[0])}, ${f(STRIPE_FADE[1])}, length(vViewPosition)));
  stripe *= 1.0 - smoothstep(${f(STRIPE_RADIUS - 100)}, ${f(STRIPE_RADIUS)}, length(vLawnXZ));
  diffuseColor.rgb *= mix(vec3(1.0), tone * (1.0 + stripe), lawn);
}
`

const inject = (source: string, chunk: string, extra: string) => source.replace(chunk, `${chunk}\n${extra}`)

/** Level 1's terrain: the flat-shaded vertex-coloured Phong with the title's lawn and mowing stripes on its greens. */
export function createLawnTerrainMaterial(): THREE.MeshPhongMaterial {
  const map = createGrassTexture(THREE.MirroredRepeatWrapping)
  const texels = map.image.data as Uint8Array
  const mean = grassMean(texels)
  const gain = lawnToneGain(texels, mean)
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLawn = { value: map }
    shader.uniforms.uLawnMean = { value: mean }
    shader.uniforms.uLawnGain = { value: gain }
    shader.vertexShader = inject(inject(shader.vertexShader, '#include <common>', vertexHead), '#include <begin_vertex>', vertexBody)
    shader.fragmentShader = inject(inject(shader.fragmentShader, '#include <common>', fragmentHead), '#include <color_fragment>', fragmentBody)
  }
  material.customProgramCacheKey = () => 'park-lawn'
  material.addEventListener('dispose', () => map.dispose())
  return material
}
