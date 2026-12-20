import * as THREE from 'three'
import type { TrackDimensions } from './trackDimensions'
import { paintedAt } from '@/levels/environments/shared/paintedParts'

type RGB = [number, number, number]

/** The station's length in eye heights, and how much of it lies behind the car's start. */
export const STATION_EYES = 9
export const STATION_BEHIND = 0.65

/** The fair's own paint (`docs/art/PERSONALITY.md`): the sign is the same board in every world. */
const CREAM = '#f6e7c1'
const OXBLOOD = '#5b1220'
const GILT = '#e9b53d'
const BULB = '#ffe7a0'
const VERMILION = '#d9301f'
/** Eave height, the awning's rise to its ridge, and its stripes, in eye heights / a count over its length. */
const EAVE = 2.4
const RISE = 0.55
const STRIPES = 10
/** The sign's lowest edge, in eye heights over the rails: the car and the rider's view pass under it. */
export const SIGN_BOTTOM = 2.25

const _hsl = { h: 0, s: 0, l: 0 }
const _other = { h: 0, s: 0, l: 0 }
/** Linear luminance the awning's colour stays under, so its cream stripes read beside it. */
const MAX_LUMINANCE = 0.2

/** A colour's chroma, its HSL into `hsl`. */
function chroma(c: RGB, hsl: typeof _hsl): number {
  new THREE.Color(c[0], c[1], c[2]).getHSL(hsl)
  return hsl.s * (1 - Math.abs(2 * hsl.l - 1))
}

/**
 * The world's colour for the awning, posts and platforms, from its track's two colours: the more colourful, darkened
 * until cream stripes read beside it; a grey track (no colour of its own) takes the fair's vermilion.
 */
export function stationTint(color1: RGB, color2: RGB): THREE.Color {
  const pick = chroma(color1, _hsl) >= chroma(color2, _other) ? _hsl : _other
  if (pick.s * (1 - Math.abs(2 * pick.l - 1)) < 0.12) return new THREE.Color(VERMILION)
  const tint = new THREE.Color().setHSL(pick.h, Math.max(pick.s, 0.55), Math.min(pick.l, 0.5))
  const luminance = tint.r * 0.2126 + tint.g * 0.7152 + tint.b * 0.0722
  return luminance > MAX_LUMINANCE ? tint.multiplyScalar(MAX_LUMINANCE / luminance) : tint
}

const place = new THREE.Matrix4()

function part(geometry: THREE.BufferGeometry, [x, y, z]: [number, number, number], color: THREE.ColorRepresentation, roll = 0) {
  place.makeRotationZ(roll).setPosition(x, y, z)
  return paintedAt(geometry, color, place)
}

const box = (size: [number, number, number], at: [number, number, number], color: THREE.ColorRepresentation, roll = 0) =>
  part(new THREE.BoxGeometry(...size), at, color, roll)

/**
 * The station at GO (#2034), a fairground ride's loading platform in the track's frame at the car's start (x right, y up,
 * z forward, the rails' centre at the origin): platforms in the world's colour with cream edges, barber-striped posts, a
 * striped awning with a scalloped valance and marquee bulbs on its eaves, and the fair's sign board over the exit,
 * gilt-lined, with bulbs along its foot. The awning and posts take the world's `tint`; the sign is the fair's own.
 */
export function stationParts(dims: TrackDimensions, tint: THREE.Color): THREE.BufferGeometry[] {
  const eye = dims.eyeHeight
  const length = eye * STATION_EYES
  const along = length * (0.5 - STATION_BEHIND)
  const side = dims.railGauge + eye * 0.9
  const deck = dims.spineOffset
  const timber = tint.clone().multiplyScalar(0.45)
  const parts: THREE.BufferGeometry[] = []

  for (const s of [1, -1]) {
    parts.push(box([eye * 1.4, eye * 0.35, length], [s * side, deck, along], tint))
    parts.push(box([eye * 0.16, eye * 0.06, length], [s * (side - eye * 0.62), deck + eye * 0.2, along], CREAM))
    for (const z of [-0.45, 0, 0.45]) {
      for (let i = 0; i < 4; i++) {
        parts.push(box([eye * 0.18, eye * 0.6, eye * 0.18], [s * (side + eye * 0.5), eye * (0.3 + 0.6 * i), along + z * length], i % 2 ? CREAM : tint))
      }
    }
  }

  // The awning: two pitched halves of stripes down the slope, alternating along the station, a scallop under each.
  const half = side + eye * 0.8
  const rise = eye * RISE
  const eave = eye * EAVE
  const slope = Math.hypot(half, rise)
  const pitch = Math.atan2(rise, half)
  const roof = length * 1.05
  const stripe = roof / STRIPES
  for (let i = 0; i < STRIPES; i++) {
    const z = along - roof / 2 + stripe * (i + 0.5)
    const color = i % 2 ? CREAM : tint
    for (const s of [1, -1]) {
      parts.push(box([slope, eye * 0.07, stripe], [(s * half) / 2, eave + rise / 2 + eye * 0.035, z], color, -s * pitch))
      parts.push(part(new THREE.ConeGeometry(stripe * 0.5, eye * 0.3, 3), [s * half, eave - eye * 0.12, z], color, Math.PI))
      for (const dz of [-0.25, 0.25]) parts.push(part(new THREE.OctahedronGeometry(eye * 0.06), [s * (half + eye * 0.03), eave + eye * 0.03, z + dz * stripe * 2], BULB))
    }
  }
  parts.push(box([eye * 0.14, eye * 0.14, roof], [0, eave + rise + eye * 0.06, along], timber))

  // The sign over the exit, in the gable: oxblood, lined out in gilt on both faces, a row of gilt and cream diamonds.
  const front = along + length / 2
  const width = 2 * (side - eye * 0.3)
  const tall = eye * 0.6
  const middle = eye * SIGN_BOTTOM + tall / 2
  parts.push(box([width, tall, eye * 0.08], [0, middle, front], OXBLOOD))
  for (const f of [1, -1]) {
    const face = front + f * eye * 0.05
    for (const y of [1, -1]) parts.push(box([width - eye * 0.16, eye * 0.04, eye * 0.02], [0, middle + y * (tall / 2 - eye * 0.08), face], GILT))
    for (const x of [1, -1]) parts.push(box([eye * 0.04, tall - eye * 0.16, eye * 0.02], [x * (width / 2 - eye * 0.08), middle, face], GILT))
    for (let i = -2; i <= 2; i++) parts.push(box([eye * 0.2, eye * 0.2, eye * 0.02], [i * width * 0.17, middle, face], i % 2 ? CREAM : GILT, Math.PI / 4))
  }
  for (let x = -width / 2 + eye * 0.1; x <= width / 2 - eye * 0.1; x += eye * 0.35) {
    parts.push(part(new THREE.OctahedronGeometry(eye * 0.06), [x, eye * SIGN_BOTTOM - eye * 0.03, front], BULB))
  }
  return parts
}
