import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import { horizontal, type Vec3 } from '@/utils/vec3'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { TRACKSIDE, tracksidePoint, type TracksideSlot } from './tracksideSlots'
import { WATER_DEPTH, WATER_Y, type Surface } from './enemyPlacement'
import {
  WATER_SEARCH_STEP, WATER_SEARCH_TRIES, clampToBounds, clearOfKeepOff, insideBounds, settle, type KeepOff,
  type PlacementBounds,
} from './placementBounds'
import { VIEW_HOLD, VIEW_LEAD, approachFacing, eyesSeeing, inViewOnApproach } from './approachView'
import { indexAhead, trackTangent, trackView } from './riderView'

/** Shares of a slot's side tried nearer the track: inside an interior when its spot is past the walls, and by `bestFacingAround`. */
const SIDE_SCALES = [1, 0.6, 0.35, 0]

/**
 * The slot, or the same spot across the track when only that side is in view on the approach (the inside of a turn);
 * inside `bounds`, also nearer the track. When none is (a tight turn faces the rider away from both sides of the
 * slot's stretch until the last moment, #543): the spot round the slot's track point, clear of the rails, that the
 * rider faces most squarely on the near approach, if that one is in view on the approach; else whichever of it and
 * the spot out along the approach's look (`whereTheApproachLooks`, #494) more of the approach's looks see.
 */
export function dryTracksidePoint(
  table: ArcTable, riderIndex: number, slot: TracksideSlot, surface: Surface, groundFn: HeightFunction, reach: number, trackScale: number,
  bounds: PlacementBounds | undefined, keepOff: readonly KeepOff[], roam: number,
): Vec3 {
  const { sideMin } = TRACKSIDE.ground
  for (const scale of bounds ? SIDE_SCALES : [1]) {
    const offset = Math.max(sideMin, Math.abs(slot.side) * scale) * Math.sign(slot.side)
    for (const side of [offset, -offset]) {
      const p = tracksidePoint(table, riderIndex, { ahead: slot.ahead, side })
      if (bounds && !insideBounds(p, bounds)) continue
      if (inViewOnApproach(table, riderIndex, slot.ahead, settle(p, surface, groundFn), reach, trackScale, groundFn)) return p
    }
  }
  const around = bestFacingAround(table, riderIndex, slot, surface, groundFn, reach, trackScale, bounds)
  if (around && inViewOnApproach(table, riderIndex, slot.ahead, settle(around, surface, groundFn), reach, trackScale, groundFn)) return around
  // Not in an interior: its boulders and pieces stand on the floor, and nothing keeps a spot off them.
  const looked = bounds ? null : whereTheApproachLooks(table, riderIndex, slot, surface, groundFn, reach, trackScale, keepOff, roam)
  const aroundSeen = around ? eyesSeeing(table, riderIndex, slot.ahead, settle(around, surface, groundFn), reach, trackScale, groundFn).length : -1
  return (looked && looked.seen > aroundSeen ? looked.p : around) ?? clampToBounds(tracksidePoint(table, riderIndex, slot), bounds)
}

/** Distances out along the rider's look tried by `whereTheApproachLooks`, nearest first. */
const LOOK_SPOT_FIRST = 300
const LOOK_SPOT_STEP = 100

/**
 * A blind approach (#494: Desert's opening climb, pitched at the sky, the track beyond its crest dropping and turning
 * away): no spot near the slot's stretch of track is in view while the rider closes on it. The spot out along the look
 * from the middle of that approach instead, offset by the slot's side: off every rail and `roam` (how far the enemy
 * wanders from its spot, #708) out of `keepOff`, at the distance the most of the approach's looks see (`eyesSeeing`;
 * the nearest of equals). Null if none is.
 */
function whereTheApproachLooks(
  table: ArcTable, riderIndex: number, slot: TracksideSlot, surface: Surface, groundFn: HeightFunction, reach: number, trackScale: number,
  keepOff: readonly KeepOff[], roam: number,
): { p: Vec3; seen: number } | null {
  const { eye, dir } = trackView(table, indexAhead(table, riderIndex, Math.max(0, slot.ahead - VIEW_LEAD) + VIEW_HOLD), trackScale)
  const look = horizontal(dir)
  let best: { p: Vec3; seen: number } | null = null
  for (let d = LOOK_SPOT_FIRST; d < reach; d += LOOK_SPOT_STEP) {
    const p = { x: eye.x + look.x * d - look.z * slot.side, y: 0, z: eye.z + look.z * d + look.x * slot.side }
    if (!clearOfKeepOff(p, keepOff, roam)) continue
    if (!clearOfTrack(table, p, TRACKSIDE.ground.sideMin)) continue
    const seen = eyesSeeing(table, riderIndex, slot.ahead, settle(p, surface, groundFn), reach, trackScale, groundFn).length
    if (seen > (best?.seen ?? 0)) best = { p, seen }
  }
  return best
}

/** `clearOfTrack` checks every sixth track sample (~20 units apart on Desert's lap). */
const TRACK_CHECK_STRIDE = 6

/** At least `clearance` from every rail of the lap (and the towers under them). */
function clearOfTrack(table: ArcTable, p: Vec3, clearance: number): boolean {
  for (let j = 0; j < table.count; j += TRACK_CHECK_STRIDE) {
    if (Math.hypot(p.x - table.x[j], p.z - table.z[j]) < clearance) return false
  }
  return true
}

/** Directions tried round a slot's track point, the first on the slot's side. */
const AROUND_DIRECTIONS = 12

/**
 * The spot within the slot's side distance of its track point, inside `bounds` and at least `sideMin` from the rails
 * near it, that the rider faces most squarely on the near approach (`approachFacing`); null if none is clear.
 */
function bestFacingAround(
  table: ArcTable, riderIndex: number, slot: TracksideSlot, surface: Surface, groundFn: HeightFunction, reach: number, trackScale: number,
  bounds?: PlacementBounds,
): Vec3 | null {
  const { sideMin } = TRACKSIDE.ground
  const i = indexAhead(table, riderIndex, slot.ahead)
  const forward = horizontal(trackTangent(table, i))
  let best: Vec3 | null = null
  let bestFacing = -Infinity
  for (const scale of SIDE_SCALES) {
    const r = Math.max(sideMin, Math.abs(slot.side) * scale)
    for (let k = 0; k < AROUND_DIRECTIONS; k++) {
      const a = (k / AROUND_DIRECTIONS) * 2 * Math.PI
      const right = Math.cos(a) * Math.sign(slot.side) * r
      const along = Math.sin(a) * r
      const p = { x: table.x[i] - forward.z * right + forward.x * along, y: 0, z: table.z[i] + forward.x * right + forward.z * along }
      if (bounds && !insideBounds(p, bounds)) continue
      if (!clearOfRails(table, i, p, sideMin)) continue
      const f = approachFacing(table, riderIndex, slot.ahead, settle(p, surface, groundFn), reach, trackScale, groundFn)
      if (f > bestFacing) {
        best = p
        bestFacing = f
      }
    }
  }
  return best
}

/** Arc either side of a slot's track point whose rails a spot round it keeps `clearance` from, sampled every step. */
const RAIL_CHECK_ARC = 600
const RAIL_CHECK_STEP = 20

function clearOfRails(table: ArcTable, index: number, p: Vec3, clearance: number): boolean {
  for (let a = -RAIL_CHECK_ARC; a <= RAIL_CHECK_ARC; a += RAIL_CHECK_STEP) {
    const j = indexAhead(table, index, a)
    if (Math.hypot(p.x - table.x[j], p.z - table.z[j]) < clearance) return false
  }
  return true
}

/**
 * The slot, or across the track, or nearer / further within the band: the first with water under it that is in view on
 * its approach, else the first with water under it, else the slot. A swimmer that laps a circle (`swimOrbit.ts` `ORBITS`,
 * given `keepOff`) takes only open sea (also `sideMin` off every rail of the lap, not just its own stretch's, and out of
 * `keepOff`: the sea stacks, #922), out at the band's far side, its middle or near its rails if there is none at the slot's.
 */
export function wetTracksidePoint(
  table: ArcTable, riderIndex: number, slot: TracksideSlot, groundFn: HeightFunction, reach: number, trackScale: number,
  keepOff: readonly KeepOff[] | null,
): Vec3 {
  const { aheadMin, aheadMax, sideMin, sideMax } = TRACKSIDE.water
  const index = buildTrackIndex(table)
  const sign = Math.sign(slot.side)
  let wet: Vec3 | null = null
  for (const offset of [Math.abs(slot.side), sideMax, (sideMin + sideMax) / 2, 2 * sideMin]) {
    let open: Vec3 | null = null
    for (let k = 0; k < WATER_SEARCH_TRIES; k++) {
      const step = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * WATER_SEARCH_STEP
      const ahead = Math.min(aheadMax, Math.max(aheadMin, slot.ahead + step))
      for (const side of [sign * offset, -sign * offset]) {
        const p = tracksidePoint(table, riderIndex, { ahead, side })
        if (groundFn(p.x, p.z) >= WATER_DEPTH) continue
        wet ??= p
        if (keepOff && (index.near(p.x, p.z, sideMin) || !clearOfKeepOff(p, keepOff, 0))) continue
        if (inViewOnApproach(table, riderIndex, ahead, { x: p.x, y: WATER_Y, z: p.z }, reach, trackScale)) return p
        open ??= p
      }
    }
    if (open || !keepOff) return open ?? wet ?? tracksidePoint(table, riderIndex, slot)
  }
  return wet ?? tracksidePoint(table, riderIndex, slot)
}
