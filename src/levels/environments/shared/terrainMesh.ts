import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { ColorRamp, ColorStop, TerrainGlow } from './types'
import { patchShader } from './patchShader'

export function sampleColorRamp(stops: ColorStop[], t: number, tmp: THREE.Color): void {
  const clamped = Math.max(0, Math.min(1, t))
  for (let i = 0; i < stops.length - 1; i++) {
    if (clamped <= stops[i + 1].height) {
      const range = stops[i + 1].height - stops[i].height
      const localT = range > 0 ? (clamped - stops[i].height) / range : 0
      tmp.copy(stops[i].color).lerp(stops[i + 1].color, localT)
      return
    }
  }
  tmp.copy(stops[stops.length - 1].color)
}

/**
 * Creates a noise-based terrain mesh with vertex coloring, chunky low-poly under flat shading.
 * `index` (`drawnTerrain`) draws a thinned ground's triangles in place of every cell's.
 */
export function createNoiseTerrain(
  ramp: ColorRamp,
  heightFn: HeightFunction,
  size: number,
  segments: number,
  index?: Uint16Array,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments)
  geo.rotateX(-Math.PI / 2)

  const pos = geo.attributes.position
  // The tallest height, which the colour ramp runs up to
  let maxH = 1
  for (let i = 0; i < pos.count; i++) {
    const y = heightFn(pos.getX(i), pos.getZ(i))
    pos.setY(i, y)
    maxH = Math.max(maxH, Math.abs(y))
  }

  geo.computeVertexNormals()
  const colors = new Float32Array(pos.count * 3)
  const tmp = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    sampleColorRamp(ramp.stops, Math.abs(pos.getY(i)) / maxH, tmp)
    // Steep slopes blend towards the cliff colour: a normal's y is 1 on the flat, 0 on a wall
    tmp.lerp(ramp.cliffColor, Math.max(0, Math.min(1, (1 - geo.attributes.normal.getY(i)) * 3)))
    tmp.toArray(colors, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  if (index) geo.setIndex(new THREE.BufferAttribute(index, 1))

  return geo
}

/** Bakes `glow.sample` into the `glow` vertex attribute that createTerrainMaterial reads. */
export function addTerrainGlow(geo: THREE.BufferGeometry, glow: TerrainGlow): void {
  const pos = geo.attributes.position
  const amounts = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) amounts[i] = glow.sample(pos.getX(i), pos.getZ(i))
  geo.setAttribute('glow', new THREE.BufferAttribute(amounts, 1))
}

/**
 * Flat-shaded vertex-coloured terrain (also the volcano's rock); with `glow`, adds
 * `glow.color * glow.intensity` scaled by the `glow` vertex attribute as emissive. Caller disposes.
 */
export function createTerrainMaterial(glow?: Pick<TerrainGlow, 'color' | 'intensity'>): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true })
  if (!glow) return material

  const glowColor = new THREE.Color(glow.color).multiplyScalar(glow.intensity)
  patchShader(material, 'terrain-glow', { uGlowColor: { value: glowColor } }, {
    common: 'attribute float glow;\nvarying float vGlow;',
    begin_vertex: 'vGlow = glow;',
  }, {
    common: 'uniform vec3 uGlowColor;\nvarying float vGlow;',
    emissivemap_fragment: 'totalEmissiveRadiance += uGlowColor * vGlow;',
  })
  return material
}
