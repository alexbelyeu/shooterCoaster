import * as THREE from 'three'
import { paintedAt, type Paint } from '@/levels/environments/shared/paintedParts'
import { patchShader } from '@/levels/environments/shared/patchShader'
import { carPart, type CarPart } from './carLivery'

type RGB = [number, number, number]

/**
 * What a world stands on the platforms in place of the fair's counter and crates (`World.station`, #2860): the ride car's
 * pieces in the station's frame (`stationParts`), none mirrored.
 */
export type StationDressing = readonly CarPart[]

/** The station's length in eye heights, and how much of it lies behind the car's start. */
export const STATION_EYES = 9
export const STATION_BEHIND = 0.65

/** The fair's own paint (`docs/art/PERSONALITY.md`). */
const CREAM = '#f6e7c1'
const VERMILION = '#d9301f'
const GILT = '#e9b53d'
const WOOD = '#8a5a34'
/** The awning's height over the rails in eye heights, and its stripes over its length. */
export const EAVE = 2.4
const STRIPES = 20
/** How far the awning's ridge stands over its eaves, in eye heights. */
const RISE = 0.7
/**
 * A platform's middle from the rails' centre, its floor, and half the awning's width, with each slope's length and pitch.
 * Numbers, not `trackDimensions`: the gauge, spine and eye height all grow with the track, so their ratios never change.
 */
const SIDE = 1.234
const FLOOR = -0.06
const HALF = 2.03
const SLOPE = 2.19
const PITCH = 0.33
/** Two bulbs along the awning make one wave. */
const WAVE_BULBS = 2
/** A vertex colour's fourth number: 0 to 1 the lamplight on it, below 0 a running bulb's phase, at `EXIT` a bulb that turns green at GO. */
export const EXIT = 2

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

/** `g` with `light(vertex)` as its colours' fourth number. */
export function withLight(g: THREE.BufferGeometry, light: (i: number) => number): THREE.BufferGeometry {
  const { color } = g.attributes
  const lit = new Float32Array(color.count * 4)
  for (let i = 0; i < color.count; i++) lit.set([...color.array.slice(i * 3, i * 3 + 3), light(i)], i * 4)
  return g.setAttribute('color', new THREE.BufferAttribute(lit, 4))
}

/**
 * The station at GO (#2034), a fairground ride's loading platform in eye heights, in the track's frame at the car's start
 * (x to the rider's left, y up, z forward, the rails' centre at the origin). What hangs under the awning stays inside its
 * front edge as seen from the seat, so the exit is no smaller for it (#2768).
 * A world's `dressing` replaces the counter and the crates; the lever stays.
 */
export function stationParts(tint: THREE.Color, inTube = false, dressing?: StationDressing): THREE.BufferGeometry[] {
  const along = STATION_EYES * (0.5 - STATION_BEHIND)
  const length = STATION_EYES * 1.05
  const parts: THREE.BufferGeometry[] = []
  const lit = (part: THREE.BufferGeometry, bulb = 0) => {
    const { position, normal } = part.attributes
    // Lamplight from the middle of the lane, a little toward the seat so what faces the rider is lit.
    parts.push(withLight(part, (i) => bulb || Math.max(0, (1.2 - position.getY(i)) * normal.getY(i) - position.getX(i) * normal.getX(i) - normal.getZ(i)) * 0.3))
  }
  const add = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, color: Paint, roll = 0, bulb = 0) => {
    const part = paintedAt(geometry, color, place.makeRotationZ(roll).setPosition(x, y, z))
    lit(part, bulb)
    // The awning shrinks to fit inside level 5's lava tube, whose rock would swallow the open one.
    if (inTube && y > 2.2) part.scale(0.5, 0.68, 1)
  }
  const box = (size: [number, number, number], x: number, y: number, z: number, color: Paint, roll = 0) =>
    add(new THREE.BoxGeometry(...size), x, y, z, color, roll)
  // Painted black: a bulb's light is all in the shader.
  const bulb = (x: number, y: number, z: number, light: number) => add(new THREE.OctahedronGeometry(0.055), x, y, z, 0, 0, light)

  for (const s of [1, -1]) {
    box([1.4, 0.35, STATION_EYES], s * SIDE, FLOOR - 0.175, along, tint)
    // Two posts a side, each four bands from the ground to the eaves.
    for (let i = 0; i < 8; i++) box([0.18, 0.6, 0.18], s * (SIDE + 0.5), 0.3 + 0.6 * (i % 4), 2.7 - (i >> 2) * 8.1, i % 2 ? CREAM : tint)
    add(new THREE.BoxGeometry(SLOPE, 0.07, length, 1, 1, STRIPES), (s * HALF) / 2, EAVE + RISE / 2, along,
      (_x, _y, z) => (Math.floor((z / length + 1) * STRIPES) % 2 ? CREAM : tint), -s * PITCH)
    // A rafter and a post of the queue rail every second eye height.
    for (let i = 0; i < 4; i++) {
      box([SLOPE, 0.1, 0.09], (s * HALF) / 2, EAVE + RISE / 2 - 0.08, 2.95 - 2 * i, WOOD, -s * PITCH)
      box([0.07, 0.45, 0.07], s * (SIDE + 0.62), FLOOR + 0.24, 2.95 - 2 * i, CREAM)
    }
    for (const y of [0.4]) box([0.05, 0.05, STATION_EYES], s * (SIDE + 0.62), FLOOR + y, along, GILT)
    for (let i = 0; i < 8; i++) for (const x of [0.7, 1.9]) bulb(s * x, EAVE + 0.58 - x / 3, 2.95 - i * 0.52, -1 - i / WAVE_BULBS)
  }
  for (let i = -3; i <= 3; i++) bulb(i * 0.26, 2.49, 3.4, EXIT)

  // The ride's lever, whose knob turns green with the exit.
  const booth = SIDE + 0.05
  box([0.05, 0.6, 0.05], booth - 0.43, FLOOR + 0.3, 2.7, CREAM, -0.12)
  bulb(booth - 0.39, FLOOR + 0.62, 2.7, EXIT)
  if (dressing) for (const part of dressing) lit(carPart(part))
  else {
    // The operator's booth, a striped counter beside the lever.
    add(new THREE.BoxGeometry(0.6, 0.5, 0.32, 5), booth, FLOOR + 0.25, 2.7, (x, y) => (y > 0.1 ? GILT : Math.floor(x / 0.12 + 2.5) % 2 ? CREAM : VERMILION))
    // Prize crates by the other post, each with a cream lid.
    for (const [x, y, size] of [[0.1, 0.18, 0.36], [-0.3, 0.15, 0.3]] as const) {
      box([size, size, size], x - SIDE, FLOOR + y, 2.7, (_x, top) => (top > 0.1 ? CREAM : WOOD))
    }
  }

  // The sign in the gable just past the awning's front (3.375): a gilt lining with the oxblood board standing proud of it.
  for (const [w, h, d, color] of [[1.7, 0.62, 0.04, GILT], [1.4, 0.4, 0.08, '#5b1220']] as const) box([w, h, d], 0, EAVE + RISE / 2, 3.45, color)
  return parts
}

/** The station's material, lit by its own bulbs. `lamps`: how far the wave has run, 1 while it runs (0: all lit), 1 from GO. */
export const stationMaterial = (lamps: THREE.Vector3): THREE.MeshStandardMaterial =>
  // An edge pixel extrapolates a round part's lamplight a little below 0: only -0.5 and under is a bulb.
  patchShader(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 'station', { uLamps: { value: lamps } }, {}, {
    common: 'uniform vec3 uLamps;',
    emissivemap_fragment: /* glsl */ `float lamp = vColor.a;
totalEmissiveRadiance += lamp > 1.5 ? vec3(1.0 - uLamps.z, 1.5 * uLamps.z, 0.1) :
vec3(1.0, 0.7, 0.4) * (lamp < -0.5 ? vec3(1.5 - uLamps.y * (0.6 - 0.6 * cos(6.28 * (lamp - uLamps.x)))) : diffuseColor.rgb * max(lamp, 0.0));`,
  })
