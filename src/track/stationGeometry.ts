import * as THREE from 'three'
import type { TrackDimensions } from './trackDimensions'
import { paintedAt } from '@/levels/environments/shared/paintedParts'

type RGB = [number, number, number]

/** The station's length in eye heights, and how much of it lies behind the car's start. */
export const STATION_EYES = 9
export const STATION_BEHIND = 0.65

/** The fair's own paint (`docs/art/PERSONALITY.md`). */
const CREAM = '#f6e7c1'
const VERMILION = '#d9301f'
/** The awning's height over the rails in eye heights, and its stripes over its length. */
export const EAVE = 2.4
const STRIPES = 8
/** How far the awning's ridge stands over its eaves, in eye heights. */
const RISE = 0.7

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
 * (x right, y up, z forward, the rails' centre at the origin): platforms in the world's `tint`, barber-striped posts, a
 * pitched awning striped in the tint and cream with marquee bulbs along its eaves, and the fair's oxblood sign lined in
 * gilt over the exit (#2050).
 */
export function stationParts(dims: TrackDimensions, tint: THREE.Color): THREE.BufferGeometry[] {
  const along = STATION_EYES * (0.5 - STATION_BEHIND)
  const side = dims.railGauge / dims.eyeHeight + 0.9
  const half = side + 0.8
  const stripe = (STATION_EYES * 1.05) / STRIPES
  const pitch = Math.atan2(RISE, half)
  const parts: THREE.BufferGeometry[] = []
  const box = (size: [number, number, number], x: number, y: number, z: number, color: THREE.ColorRepresentation, roll = 0) =>
    parts.push(paintedAt(new THREE.BoxGeometry(...size), color, place.makeRotationZ(roll).setPosition(x, y, z)))
  for (const s of [1, -1]) {
    box([1.4, 0.35, STATION_EYES], s * side, dims.spineOffset / dims.eyeHeight, along, tint)
    // Two posts a side, each four bands from the ground to the eaves.
    for (let i = 0; i < 8; i++) box([0.18, 0.6, 0.18], s * (side + 0.5), 0.3 + 0.6 * (i % 4), along + ((i >> 2) - 0.5) * 0.9 * STATION_EYES, i % 2 ? CREAM : tint)
  }
  for (let i = 0; i < STRIPES; i++) {
    const z = along + stripe * (i + 0.5 - STRIPES / 2)
    for (const s of [1, -1]) {
      // Each stripe pitched from the ridge down to its eave, so the rider sees both slopes' stripes.
      box([Math.hypot(half, RISE) + 0.04, 0.07, stripe], (s * half) / 2, EAVE + RISE / 2, z, i % 2 ? CREAM : tint, -s * pitch)
      // A bulb on every other stripe: the level 7 smoke holds the scene to its triangle budget.
      if (!(i % 2)) box([0.16, 0.16, 0.16], s * half, EAVE - 0.1, z, CREAM)
    }
  }
  // The sign in the gable just past the awning's front (3.375): a gilt lining with the oxblood board standing proud of it.
  for (const [w, h, d, color] of [[1.7, 0.62, 0.04, '#e9b53d'], [1.4, 0.4, 0.08, '#5b1220']] as const) box([w, h, d], 0, EAVE + RISE / 2, 3.45, color)
  return parts
}
