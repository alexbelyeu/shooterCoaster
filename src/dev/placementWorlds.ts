import type { EnemyWave, Formation, RiddenLevel } from '@/types/level'
import type { ChoreographedFormation } from '@/entities/spawning/formations'
import { ENEMY_PLACEMENT } from '@/entities/spawning/enemyPlacement'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable, type ArcTable } from '@/track/arcLength'
import { sampleTrackPath } from '@/utils/terrainNoise'
import { BIOMES, biomeHeightFunction } from '@/levels/environments/biomeRegistry'
import { drawnTerrain } from '@/utils/thinTerrain'
import { getTrackDimensions } from '@/track/trackDimensions'
import { hardRouteFor } from '@/track/mechanics'
import { rideAheadOfWaves, type RideAhead } from '@/entities/spawning/rideAhead'
import { rideModel } from '@/track/ridePhysics'
import type { Vec3 } from '@/utils/vec3'
import { trackPoint } from '@/entities/spawning/riderView'
import { MIN_HORIZONTAL_FOV } from '@/track/cameraFov.hot'
import { RideBuilder } from '@/track/elements/rideBuilder'
import { DEMO_EYE } from '@/track/elements/demoRide'
import { backwards, placeMechanics } from '@/track/elements/mechanicElements'
import { MECHANICS_SPEEDS } from '@/track/elements/mechanicsRide'
import { bankedTurn } from '@/track/elements/elements'
import { createSplineCurve } from '@/track/curves/SplineCurve'

export const choreographed = (f: Formation | undefined): f is ChoreographedFormation => !!f && f !== 'scatter'
export const besideTrack = (w: EnemyWave) => !choreographed(w.formation) && ENEMY_PLACEMENT[w.type].scatter === 'trackside'

export function world(level: RiddenLevel) {
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
  const heightFn = biomeHeightFunction(level.biome, trackSamples)
  const groundFn = drawnTerrain(level.biome, heightFn, trackSamples).surface
  // What EnemySpawner hands each wave: the ride from GO over its entry and its window.
  const { trackScale } = getTrackDimensions(level.track)
  const hardRoute = hardRouteFor(curve, level.track.mechanics)
  const rides = rideAheadOfWaves(table, rideModel(level.track, table), level.enemies, level.boss?.at, trackScale)
  const rideFor = (wave: EnemyWave) => rides[level.enemies.indexOf(wave)]
  // A hard-route wave (#720) is placed along the hard route's table.
  const tableFor = (wave: EnemyWave) => (wave.route ? hardRoute!.table : table)
  return { level, table, tableFor, groundFn, rideFor, trackScale, bounds: BIOMES[level.biome].bounds, keepOff: BIOMES[level.biome].keepOff?.(groundFn, table) ?? [] }
}

export const STILL: RideAhead = { entry: 0, window: 0, trackScale: 1 }

export const RIDER_FRACTIONS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
export const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

export function nearestIndex(table: ArcTable, p: Vec3): number {
  let best = 0
  for (let i = 1; i < table.count; i++) if (dist(trackPoint(table, i), p) < dist(trackPoint(table, best), p)) best = i
  return best
}

/** Cosine of the bearing of `p` off the view's horizontal look direction. */
export function bearingCos(view: { eye: Vec3; dir: Vec3 }, p: Vec3): number {
  const d = { x: p.x - view.eye.x, z: p.z - view.eye.z }
  return (d.x * view.dir.x + d.z * view.dir.z) / (Math.hypot(d.x, d.z) * Math.hypot(view.dir.x, view.dir.z))
}

export const HALF_FOV_COS = Math.cos((MIN_HORIZONTAL_FOV * Math.PI) / 360)

/** A long loop whose backwards stretch is a 2 km straight, so a group's anchor lands on the track ridden rather than the fallback. */
export function longBackwardsRide() {
  const b = new RideBuilder({ x: 0, y: 70, z: 0, eyeHeight: DEMO_EYE })
  b.straight(1500)
  const m = backwards(b, () => b.straight(2000), { speed: MECHANICS_SPEEDS.backwards })
  b.straight(500)
  bankedTurn(b, { angle: Math.PI, radius: 300 })
  b.straight(4000)
  bankedTurn(b, { angle: Math.PI, radius: 300 })
  const curve = createSplineCurve(b.points)
  return { curve, mechanics: placeMechanics(curve, [m]) }
}
