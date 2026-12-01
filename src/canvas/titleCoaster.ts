/**
 * The title park's coaster (#419): the train's place is a pure function of time, so the camera can frame it and the posters hold it.
 * Its loops' shapes and the per-frame lookups are in `titleCoaster.hot.ts`.
 */

import * as THREE from 'three'
import type { TrackCurve } from '@/track/curves/TrackCurve'
import { buildArcTable, type ArcTable } from '@/track/arcLength'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import type { Vec3 } from './titleCamera.hot'
import { crossingLoopPoint, leadDistanceAt, loopPointAt, loopTangentAt, mainLoopPoint } from './titleCoaster.hot'

/** Rides at track scale 1.6 (`getTrackDimensions`), so the cars read at the park's scale (36-unit tents). */
export const TITLE_TRACK_SCALAR = 51.2

/** Train speed (units/s): v = sqrt(v0² + 2g (top − y)), so the crests are slow and the dips fast. */
const CREST_SPEED = 18
const GRAVITY = 12
export const CARS = 4
/** Arc distance between car centres. */
export const CAR_SPACING = 10
const TIME_SAMPLES = 2048

/** A closed light loop: its centreline at t in [0, 1], and where its lead car starts. */
export interface TitleLoop {
  point(t: number, out: THREE.Vector3): THREE.Vector3
  start: number
}

/** The hero loop round the park; its lead car starts on the far side of the orbit camera's first view (t = 0 looks from +x), coming round. */
export const MAIN_LOOP: TitleLoop = {
  point: mainLoopPoint,
  start: 2.3 / (Math.PI * 2),
}

/** The crossing loop out past the midway, low under the hero loop (its shape: `crossingLoopPoint`). */
export const CROSSING_LOOP: TitleLoop = {
  point: crossingLoopPoint,
  start: 0.55,
}

function createTitleCurve(trackPoint: TitleLoop['point']): TrackCurve {
  const point = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const p1 = new THREE.Vector3()
  const p2 = new THREE.Vector3()
  return {
    getPointAt: (t) => trackPoint(t, point),
    getTangentAt: (t) => loopTangentAt(trackPoint, t, p1, p2, tangent),
  }
}

export interface TitleRide {
  curve: TrackCurve
  table: ArcTable
  /** Seconds per lap. */
  lapS: number
  /** Arc distance of the lead car at `time` seconds since the title appeared. */
  leadDistance(time: number): number
  /** Track centreline point at arc distance `dist` (any distance: wraps). */
  pointAt(dist: number, out: Vec3): Vec3
}

export function trainSpeed(y: number, crestY: number): number {
  return Math.sqrt(CREST_SPEED * CREST_SPEED + 2 * GRAVITY * Math.max(0, crestY - y))
}

const loopTracks = new WeakMap<TitleLoop, { curve: TrackCurve; table: ArcTable }>()

/** A loop's curve and arc table, built once and shared by its ride and the park's track clearance (`titlePark.ts`). */
export function loopTrack(loop: TitleLoop): { curve: TrackCurve; table: ArcTable } {
  let track = loopTracks.get(loop)
  if (!track) {
    const curve = createTitleCurve(loop.point)
    track = { curve, table: buildArcTable(curve, 4096) }
    loopTracks.set(loop, track)
  }
  return track
}

export function createTitleRide(loop: TitleLoop = MAIN_LOOP): TitleRide {
  const { curve, table } = loopTrack(loop)
  let crestY = -Infinity
  for (let i = 0; i < table.count; i++) crestY = Math.max(crestY, table.y[i])

  const ds = table.length / TIME_SAMPLES
  const times = new Float64Array(TIME_SAMPLES + 1)
  const p = new THREE.Vector3()
  for (let i = 1; i <= TIME_SAMPLES; i++) {
    const t = tAtLoopDistance(table, (i - 0.5) * ds)
    times[i] = times[i - 1] + ds / trainSpeed(curve.getPointAt(t).y, crestY)
  }
  const lapS = times[TIME_SAMPLES]
  const startDist = loop.start * table.length

  return {
    curve,
    table,
    lapS,
    leadDistance: (time) => leadDistanceAt(times, ds, startDist, table.length, time),
    pointAt: (dist, out) => loopPointAt(loop.point, table, dist, p, out),
  }
}
