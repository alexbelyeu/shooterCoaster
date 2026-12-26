import * as THREE from 'three'
import type { TrackDimensions } from './trackDimensions'
import { paintedAt, type Paint } from '@/levels/environments/shared/paintedParts'
import { patchShader } from '@/levels/environments/shared/patchShader'

type RGB = [number, number, number]

/** The station's length in eye heights, and how much of it lies behind the car's start. */
export const STATION_EYES = 9
export const STATION_BEHIND = 0.65

/** The fair's own paint (`docs/art/PERSONALITY.md`). */
const CREAM = '#f6e7c1'
const VERMILION = '#d9301f'
const GILT = '#e9b53d'
const OXBLOOD = '#5b1220'
/** The awning's height over the rails in eye heights, and its stripes over its length. */
export const EAVE = 2.4
const STRIPES = 20
/** How far the awning's ridge stands over its eaves, in eye heights. */
const RISE = 0.7
/** The awning inside a lava tube (level 5), whose rock would swallow the open one: half its width, its eaves, its rise and its sign's size. */
const IN_TUBE = [1, 1.65, 0.45, 0.7] as const
/** The running bulbs' spacing along the awning, and how many of them make one wave. */
const BULB_STEP = 0.28
const WAVE_BULBS = 4
const BULBS = 16
/** A vertex colour's fourth number: up to 1 the lamplight on it, from `RUNNING` a bulb plus its phase, at `EXIT` one that turns green at GO. */
export const RUNNING = 2
export const EXIT = 4

const chroma = (c: RGB) => Math.max(...c) - Math.min(...c)

/**
 * The world's colour for the awning, posts and platforms: the more colourful of its track's two colours, darkened to a
 * linear luminance of 0.2 at most so cream stripes read beside it; a grey track takes the fair's vermilion.
 */
export function stationTint(color1: RGB, color2: RGB): THREE.Color {
  const pick = chroma(color1) >= chroma(color2) ? color1 : color2
  const tint = chroma(pick) < 0.12 ? new THREE.Color(VERMILION) : new THREE.Color(...pick)
  return tint.multiplyScalar(Math.min(1, 0.2 / (tint.r * 0.2126 + tint.g * 0.7152 + tint.b * 0.0722)))
}

const place = new THREE.Matrix4()
const at = new THREE.Vector3()
const normal = new THREE.Vector3()

/** `g` with `light(vertex)` as its colours' fourth number. */
export function withLight(g: THREE.BufferGeometry, light: (i: number) => number): THREE.BufferGeometry {
  const { color } = g.attributes
  const lit = new Float32Array(color.count * 4)
  for (let i = 0; i < color.count; i++) lit.set([color.getX(i), color.getY(i), color.getZ(i), light(i)], i * 4)
  return g.setAttribute('color', new THREE.BufferAttribute(lit, 4))
}

/** The light on a vertex from a line of lamps `height` over the rails, a little toward the seat so what faces the rider is lit. */
function lamplight({ attributes: { position, normal: normals } }: THREE.BufferGeometry, i: number, height: number): number {
  at.fromBufferAttribute(position, i)
  at.set(-at.x, height - at.y, -0.8)
  const distance = at.length()
  return Math.max(0, normal.fromBufferAttribute(normals, i).dot(at) / distance) / (1 + 0.15 * distance * distance)
}

/**
 * The station at GO (#2034), a fairground ride's loading platform in eye heights, in the track's frame at the car's start
 * (x to the rider's left, y up, z forward, the rails' centre at the origin). What hangs under the awning stays inside its
 * front edge as seen from the seat, so the exit is no smaller for it (#2768).
 */
export function stationParts(dims: TrackDimensions, tint: THREE.Color, inTube = false): THREE.BufferGeometry[] {
  const along = STATION_EYES * (0.5 - STATION_BEHIND)
  const side = dims.railGauge / dims.eyeHeight + 0.9
  const [half, eave, rise, sign] = inTube ? IN_TUBE : [side + 0.8, EAVE, RISE, 1]
  const length = STATION_EYES * 1.05
  const pitch = Math.atan2(rise, half)
  const floor = dims.spineOffset / dims.eyeHeight + 0.175
  const beam = tint.clone().multiplyScalar(0.45)
  const parts: THREE.BufferGeometry[] = []
  const add = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, color: Paint, roll = 0) => {
    const part = paintedAt(geometry, color, place.makeRotationZ(roll).setPosition(x, y, z))
    parts.push(withLight(part, (i) => lamplight(part, i, eave)))
  }
  const box = (size: [number, number, number], x: number, y: number, z: number, color: Paint, roll = 0) =>
    add(new THREE.BoxGeometry(...size), x, y, z, color, roll)
  const bulb = (x: number, y: number, z: number, light: number) =>
    parts.push(withLight(paintedAt(new THREE.IcosahedronGeometry(0.045), CREAM, place.makeTranslation(x, y, z)), () => light))
  const roofY = (x: number) => eave + rise * (1 - Math.abs(x) / half)

  for (const s of [1, -1]) {
    box([1.4, 0.35, STATION_EYES], s * side, floor - 0.175, along, tint)
    // Two posts a side, each four bands from the ground to the eaves.
    for (let i = 0; i < 8; i++) box([0.18, 0.6, 0.18], s * (side + 0.5), 0.3 + 0.6 * (i % 4), along + ((i >> 2) - 0.5) * 0.9 * STATION_EYES, i % 2 ? CREAM : tint)
    const slope = Math.hypot(half, rise) + 0.04
    add(new THREE.BoxGeometry(slope, 0.07, length, 1, 1, STRIPES), (s * half) / 2, eave + rise / 2, along,
      (_x, _y, z) => (Math.floor((z / length + 0.5) * STRIPES * 0.9999) % 2 ? CREAM : tint), -s * pitch)
    for (let i = 0; i < 9; i++) box([slope, 0.1, 0.09], (s * half) / 2, eave + rise / 2 - 0.08, 2.95 - i, beam, -s * pitch)
    // The queue rail along the platform's outer edge.
    for (const y of [0.24, 0.45]) box([0.05, 0.05, 4], s * (side + 0.62), floor + y, 1.1, GILT)
    for (let i = 0; i < 6; i++) box([0.07, 0.47, 0.07], s * (side + 0.62), floor + 0.235, 3.05 - i * 0.78, CREAM)
    for (let i = 0; i < BULBS; i++) {
      const z = 2.95 - i * BULB_STEP
      for (const x of [half * 0.34, half - 0.1]) bulb(s * x, roofY(x) - 0.12, z, RUNNING + ((BULBS - i) % WAVE_BULBS) / WAVE_BULBS)
    }
    for (const k of [0.52, 0.66, 0.8]) bulb(s * k * half, roofY(k * half) - 0.12, 3.1, EXIT)
    bulb(s * 0.78 * sign, eave + rise / 2, 3.4, EXIT)
  }
  for (let i = -3; i <= 3; i++) bulb(i * 0.26 * sign, eave + rise / 2 - 0.26 * sign, 3.4, EXIT)

  // The operator's booth, a striped counter with the ride's lever beside it and a lamp that answers GO.
  const booth = side + 0.05
  add(new THREE.BoxGeometry(0.6, 0.5, 0.32, 5), booth, floor + 0.25, 2.6, (x) => (Math.floor((x / 0.6 + 0.5) * 5) % 2 ? CREAM : VERMILION))
  box([0.68, 0.05, 0.4], booth, floor + 0.525, 2.6, GILT)
  bulb(booth + 0.2, floor + 0.61, 2.6, EXIT)
  box([0.16, 0.1, 0.3], booth - 0.46, floor + 0.05, 2.6, OXBLOOD)
  box([0.05, 0.6, 0.05], booth - 0.43, floor + 0.35, 2.6, CREAM, -0.12)
  box([0.11, 0.11, 0.11], booth - 0.39, floor + 0.66, 2.6, GILT, -0.12)
  // Prize crates by the other post, each with a cream lid.
  for (const [x, y, z, size] of [[0.12 - side, 0, 2.75, 0.36], [-side - 0.26, 0, 2.5, 0.3], [0.06 - side, 0.4, 2.77, 0.24]] as const) {
    box([size, size, size], x, floor + y + size / 2, z, '#8a5a34')
    box([size + 0.03, 0.04, size + 0.03], x, floor + y + size + 0.02, z, CREAM)
  }

  // The sign in the gable just past the awning's front (3.375): a gilt lining with the oxblood board standing proud of it.
  for (const [w, h, d, color] of [[1.7, 0.62, 0.04, GILT], [1.4, 0.4, 0.08, OXBLOOD]] as const) box([w * sign, h * sign, d], 0, eave + rise / 2, 3.45, color)
  return parts
}

const LAMPS = `
  float lamp = vColor.a;
  if (lamp < 1.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * lamp;
  else {
    diffuseColor.rgb = vec3(0.0);
    float wave = 0.5 + 0.5 * cos(6.2832 * (lamp - uLamps.x));
    totalEmissiveRadiance += lamp > 3.5 ? mix(vec3(0.9, 0.06, 0.02), vec3(0.1, 1.5, 0.25), uLamps.z) : vec3(1.5, 1.0, 0.42) * mix(1.0, 0.2 + 0.8 * wave, uLamps.y);
  }`

/** The station's material, lit by its own bulbs. `lamps`: how far the wave has run, 1 while it runs (0: all lit), 1 from GO. */
export const stationMaterial = (lamps: THREE.Vector3): THREE.MeshStandardMaterial =>
  patchShader(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 'station', { uLamps: { value: lamps } }, {}, {
    common: 'uniform vec3 uLamps;',
    emissivemap_fragment: LAMPS,
  })
