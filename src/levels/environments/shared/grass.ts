import * as THREE from 'three'
import { smoothstep } from '@/utils/ease'

// The fair's lawn, shared by the title park's ground and the lawn shader (`lawn.ts`): soft patches of tone baked into
// one texture, never one flat green (per-pixel noise doubled the phone's frame time on the title, #454).

/** World units one texture tile covers: the title's ground plane. */
export const GRASS_TILE = 2400
const GRASS_TEXELS = 512

/** A steady random value, 0 to 1, for each whole `ix`, `iy` and `seed`. */
export function lattice(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth noise, 0 to 1, through `lattice` values `cell` apart. */
export function valueNoise(x: number, y: number, cell: number, seed: number): number {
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
