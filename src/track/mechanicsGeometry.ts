import * as THREE from 'three'
import type { RideMechanic } from '@/types/level'
import type { TrackCurve } from './curves/TrackCurve'
import type { TrackDimensions } from './trackDimensions'
import { buildArcTable, type ArcTable } from './arcLength'
import { tAtDistance } from './arcLength.hot'
import { buildTrackGeometry, trackFrame } from './trackGeometry'
import { dropPieceLength } from './mechanics'
import { mergePainted, paintedAt } from '@/levels/environments/shared/paintedParts'
import { stationParts, withLight, type StationDressing } from './stationGeometry'

type RGB = [number, number, number]

const STEEL = '#9aa3ad'
const FIN = '#d8893a'
/** The fair's paint (`docs/art/PERSONALITY.md`): a tow's rails' ends (#1888) and a turntable's wedges (#2258: in dark steel its disc read as a hole in the lava). */
const VERMILION = '#d9301f'
const CREAM = '#f6e7c1'
const TURNTABLE_WEDGES = 12
const PENNANTS = ['#d9301f', '#e9b53d', '#63b7e6'] as const

const point = new THREE.Vector3()
const forward = new THREE.Vector3()
const right = new THREE.Vector3()
const up = new THREE.Vector3()
const matrix = new THREE.Matrix4()
const turn = new THREE.Matrix4()

/** A box `size` (right, up, forward) centred `offset` from the track's frame at t, turned `roll` about the track's forward. */
function frameBox(curve: TrackCurve, t: number, size: [number, number, number], offset: [number, number, number], color: string, roll = 0) {
  return framePart(curve, t, new THREE.BoxGeometry(...size), offset, color, roll)
}

function framePart(curve: TrackCurve, t: number, geometry: THREE.BufferGeometry, offset: [number, number, number], color: string, roll = 0) {
  trackFrame(curve, t, point, forward, right, up)
  point.addScaledVector(right, offset[0]).addScaledVector(up, offset[1]).addScaledVector(forward, offset[2])
  matrix.makeBasis(right, up, forward).setPosition(point)
  if (roll) matrix.multiply(turn.makeRotationZ(roll))
  return paintedAt(geometry, color, matrix)
}

/** The station (`stationGeometry.ts`) placed in the track's frame at the car's start, and its launch fins. */
function station(curve: TrackCurve, table: ArcTable, m: RideMechanic, dims: TrackDimensions, tint: THREE.Color, dressing?: StationDressing): THREE.BufferGeometry[] {
  trackFrame(curve, m.from, point, forward, right, up)
  matrix.makeBasis(right, up, forward).scale(up.setScalar(dims.eyeHeight)).setPosition(point)
  // Level 5's lava tube closes round the station's front.
  const inTube = table.tunnels?.some((t) => t.fromS < 3 * dims.eyeHeight)
  const parts = stationParts(tint, inTube, dressing).map((g) => g.applyMatrix4(matrix))
  // Launch fins down the middle, one per tie, from the car's start to the launch's end.
  const fin: [number, number, number] = [dims.railRadius * 0.8, dims.railRadius * 3, dims.tieSpacing * 0.55]
  for (let d = m.from * table.length; d < m.to * table.length; d += dims.tieSpacing) {
    parts.push(frameBox(curve, tAtDistance(table, d), fin, [0, dims.railRadius * 1.5, 0], FIN))
  }
  return parts
}

/** Two guide posts either side of the shaft, from the bottom's rails to above the top's; `margin` grows each on every side. */
function dropGuides(curve: TrackCurve, m: RideMechanic, dims: TrackDimensions, margin = 0): THREE.BufferGeometry[] {
  const top = curve.getPointAt(m.from).clone()
  const bottom = curve.getPointAt(m.to).clone()
  const heading = curve.getTangentAt(m.from).clone().setY(0).normalize()
  const across = new THREE.Vector3(heading.z, 0, -heading.x)
  const height = top.y - bottom.y + dims.eyeHeight * 2
  const reach = dims.railGauge + dims.eyeHeight * 0.6
  const along = dropPieceLength(dims.eyeHeight) / 2
  const width = dims.eyeHeight * 0.2 + margin * 2
  const parts: THREE.BufferGeometry[] = []
  for (const s of [1, -1]) {
    for (const f of [1, -1]) {
      const at = top.clone().setY(bottom.y + height / 2).addScaledVector(across, s * reach).addScaledVector(heading, f * along)
      matrix.makeBasis(across, THREE.Object3D.DEFAULT_UP, heading).setPosition(at)
      parts.push(paintedAt(new THREE.BoxGeometry(width, height + margin * 2, width), STEEL, matrix))
    }
  }
  return parts
}

/** A drop track's guide posts, a little bigger: drawn back faces only, in a glowing colour, they edge the posts with light (#2325). */
export function buildDropGuideEdges(curve: TrackCurve, m: RideMechanic, dims: TrackDimensions): THREE.BufferGeometry {
  return mergePainted(dropGuides(curve, m, dims, dims.eyeHeight * 0.014))
}

/**
 * Where a tow's rails end (#1888), at both cuts: a buffer beam across the rails and a fairground gate over them,
 * vermilion-and-cream posts, a chevron board on top and a string of pennants, so the cut reads from the lift's crest as
 * the ride's own and not a missing piece of track. The car passes under the board and the pennants.
 */
function towEnds(curve: TrackCurve, m: RideMechanic, dims: TrackDimensions): THREE.BufferGeometry[] {
  const eye = dims.eyeHeight
  const post = dims.railGauge + eye * 0.7
  const board = eye * 2.25
  const parts: THREE.BufferGeometry[] = []
  for (const t of [m.from, m.to]) {
    const box = (size: [number, number, number], x: number, y: number, color: string, roll = 0) => parts.push(frameBox(curve, t, size, [x, y, 0], color, roll))
    box([2 * post, eye * 0.25, eye * 0.2], 0, eye * 0.15, VERMILION)
    box([2 * post + eye * 0.5, eye * 0.7, eye * 0.06], 0, board, VERMILION)
    for (let i = 0; i < 6; i++) {
      for (const x of [post, -post]) box([eye * 0.14, eye * 0.5, eye * 0.14], x, dims.spineOffset + eye * (0.25 + 0.5 * i), i % 2 ? CREAM : VERMILION)
    }
    // Cream chevrons pointing down at the cut, on both faces, and pennants under them, well over the rider's eye.
    for (let i = 0; i < 4; i++) {
      for (const s of [1, -1]) box([eye * 0.42, eye * 0.1, eye * 0.1], (i - 1.5) * (post / 2 + eye * 0.125) + s * eye * 0.15, board, CREAM, (s * Math.PI) / 4)
    }
    for (let i = 0; i < 9; i++) {
      parts.push(framePart(curve, t, new THREE.ConeGeometry(eye * 0.09, eye * 0.22, 3), [post * ((2 * i + 1) / 9 - 1), eye * 1.67, 0], PENNANTS[i % 3], Math.PI))
    }
  }
  return parts
}

/**
 * The mechanics' structures (#699) as one vertex-coloured geometry: station and fins, drop guides, turntables, a tow's
 * ends; null if none. `tint` is the world's colour on the station (`stationTint`), `dressing` its own things there.
 */
export function buildMechanicsGeometry(
  curve: TrackCurve,
  table: ArcTable,
  mechanics: readonly RideMechanic[],
  dims: TrackDimensions,
  tint: THREE.Color,
  dressing?: StationDressing,
): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = []
  const disc = (t: number) => {
    trackFrame(curve, t, point, forward, right, up)
    point.addScaledVector(up, dims.spineOffset - dims.eyeHeight * 0.1)
    matrix.makeBasis(right, up, forward).setPosition(point)
    const radius = dims.eyeHeight * 1.4
    const wedge = (2 * Math.PI) / TURNTABLE_WEDGES
    for (let i = 0; i < TURNTABLE_WEDGES; i++) {
      parts.push(paintedAt(new THREE.CylinderGeometry(radius, radius, dims.eyeHeight * 0.15, 2, 1, false, i * wedge, wedge), i % 2 ? CREAM : VERMILION, matrix))
    }
  }
  for (const m of mechanics) {
    if (m.kind === 'station') parts.push(...station(curve, table, m, dims, tint, dressing))
    else if (m.kind === 'dropTrack') parts.push(...dropGuides(curve, m, dims))
    else if (m.kind === 'tow') parts.push(...towEnds(curve, m, dims))
    else if (m.kind === 'backwards') {
      disc(m.from)
      disc(m.to)
    }
  }
  return parts.length ? mergePainted(parts.map((g) => (g.attributes.color.itemSize === 4 ? g : withLight(g, () => 0)))) : null
}

/** A straight run of track `length` long along +z, centred on the origin. */
function straightCurve(length: number): TrackCurve {
  const p = new THREE.Vector3()
  const tangent = new THREE.Vector3(0, 0, 1)
  return {
    getPointAt: (t) => p.set(0, 0, (t - 0.5) * length),
    getTangentAt: () => tangent,
  }
}

/** The drop track's piece: rails and ties along +z, centred on the car (`mechanics.hot.ts` `dropPiecePosition`). */
export function buildDropPieceGeometry(dims: TrackDimensions, color1: RGB, color2: RGB): THREE.BufferGeometry {
  const curve = straightCurve(dropPieceLength(dims.eyeHeight))
  return buildTrackGeometry(curve, buildArcTable(curve, 64), dims, 8, color1, color2)
}
