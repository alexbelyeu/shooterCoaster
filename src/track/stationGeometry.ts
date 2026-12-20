import * as THREE from 'three'
import type { TrackDimensions } from './trackDimensions'
import { paintedAt, type Paint } from '@/levels/environments/shared/paintedParts'

type RGB = [number, number, number]
/** A box's width, height and depth, then its segments along each. */
type Size = [number, number, number, number?, number?, number?]

/** The station's length in eye heights, and how much of it lies behind the car's start. */
export const STATION_EYES = 9
export const STATION_BEHIND = 0.65

/** The fair's own paint (`docs/art/PERSONALITY.md`). */
const CREAM = '#f6e7c1'
const BULB = '#ffe7a0'
const VERMILION = '#d9301f'
/** The awning's height over the rails in eye heights, and its stripes over its length. */
export const EAVE = 2.4
const STRIPES = 10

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

/**
 * The station at GO (#2034), a fairground ride's loading platform in eye heights, in the track's frame at the car's start
 * (x right, y up, z forward, the rails' centre at the origin): platforms in the world's `tint`,
 * barber-striped posts, and an awning striped in the tint and cream with marquee bulbs along its eaves.
 */
export function stationParts(dims: TrackDimensions, tint: THREE.Color): THREE.BufferGeometry[] {
  const along = STATION_EYES * (0.5 - STATION_BEHIND)
  const side = dims.railGauge / dims.eyeHeight + 0.9
  const deck = dims.spineOffset / dims.eyeHeight
  const half = side + 0.8
  const stripe = (STATION_EYES * 1.05) / STRIPES
  const parts: THREE.BufferGeometry[] = []
  const box = (size: [number, number, number], x: number, y: number, z: number, color: THREE.ColorRepresentation) =>
    parts.push(paintedAt(new THREE.BoxGeometry(...size), color, place.makeTranslation(x, y, z)))
  for (const s of [1, -1]) {
    box([1.4, 0.35, STATION_EYES], s * side, deck, along, tint)
    // Three posts a side, each four bands from the ground to the eaves.
    for (let i = 0; i < 12; i++) box([0.18, 0.6, 0.18], s * (side + 0.5), 0.3 + 0.6 * (i % 4), along + ((i >> 2) - 1) * 0.45 * STATION_EYES, i % 2 ? CREAM : tint)
    for (let i = 0; i < STRIPES; i++) box([0.16, 0.16, 0.16], s * half, EAVE - 0.1, along + stripe * (i + 0.5 - STRIPES / 2), BULB)
  }
  for (let i = 0; i < STRIPES; i++) box([2 * half, 0.07, stripe], 0, EAVE, along + stripe * (i + 0.5 - STRIPES / 2), i % 2 ? CREAM : tint)
  return parts
}
