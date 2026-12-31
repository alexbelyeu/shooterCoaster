import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { distanceAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { seatUp } from '@/track/trackGeometry'
import { eyeClearance } from '@/track/elements/headChopper'
import { buildTrackGeometry } from '@/track/trackGeometry'
import { getTrackDimensions } from '@/track/trackDimensions'
import { LOOK_AHEAD_UNITS, lookAheadDirection } from '@/track/cameraRig.hot'
import { tourPose } from '@/track/introCamera.hot'
import { buildIntroTour } from '@/track/introTour'
import { type JunctionMechanic, buildJunction, switchPose } from '@/track/mechanics'
import { gymFloor } from './config'
import { STONE_CRAWL } from './stoneCrawl.hot'
import { BASE_VERTICAL_FOV, fovForAspect, MIN_HORIZONTAL_FOV } from '@/track/cameraFov.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { getLevelConfig } from '@/levels/LevelRegistry'
import {
  MEDUSA_BODY,
  MEDUSA_BUST,
  MEDUSA_CRANE,
  MEDUSA_HUB,
  MEDUSA_LOOM,
  MEDUSA_RISE,
  SNAKE_LEAN,
  SNAKE,
  bustClearance,
} from '@/entities/bosses/medusaMotion'
import { MEDUSA_SIZE, SNAKE_SLOTS, type SnakeSlot } from '@/entities/bosses/bossBodies'
import { bodyPlacement, craneAcross, laySnake, leanIntoView, yawToward } from '@/entities/bosses/medusaMotion.hot'
import {
  ARCH,
  BLOCKOUT_BOXES,
  FLAME,
  HALL,
  STAR,
  archAxial,
  archOpeningClearance,
  distanceToBox,
  floorAt,
  piece,
  toBlockout,
  toWorld,
  type Vec3,
} from './blockout'
import { GYM_SCALE } from './scale'
import { GYM_TRACK, RAIL_CLEARANCE } from './gymTrack'
import { meshClearance } from './geometryChecks'
import { buildHall, holdGeometry } from './hallGeometry'
import { gym } from './index'
import { darkSectionDepth } from '@/track/darkSection.hot'

/** The roof trusses' bottom chords (`hallGeometry.ts`). */
const TRUSS_UNDERSIDE = HALL.h - 4.5
const caveRoof = piece('floor', 'ewsmmqw')
/** The Training Area's cave, open to the hall under its roof. */
const CAVE = { minX: caveRoof.x - caveRoof.w / 2, maxX: caveRoof.x + caveRoof.w / 2, roof: caveRoof.base }
/** Vertical half-angle of the view at the coaster camera's base FOV (narrow screens only widen it). */
const VERTICAL_HALF_FOV = BASE_VERTICAL_FOV / 2
/** Seconds from the Medusa's arrival that her crown snake stays in the rider's view (#856). */
const CROWN_IN_VIEW_SECONDS = 2.5
/** Level seconds of her stare, a little inside the ride review's 49.4–52.8 s (#2032, seed 1337). */
const STARE_SECONDS = [49.5, 52.5] as const
/** The ride review's `boss aim` (`e2e/pacingMetric.mjs` `AIM_CENTRAL`): a weak point in the middle 60% of its 16:9 view each way. */
const AIM_CENTRAL = 0.6
const REVIEW_ASPECT = 16 / 9
/** Level seconds from the Medusa's second four snakes opening to her crown snake's fight, for riders of 2.6 to 3.3 hits a second (#2315). */
const PHONE_FIGHT_SECONDS = [45, 54] as const
const N = 4000
const DEG = 180 / Math.PI

const curve = createTrackCurve(GYM_TRACK)
const table = buildArcTable(curve)
const speeds = rideModel(GYM_TRACK, table)
const dims = getTrackDimensions(GYM_TRACK)
/** Arc distance ridden every 0.1 s from GO. */
const profile = rideProfile(table, speeds, RUN_SECONDS + 5)
/** N samples by arc length, in blockout metres. */
const track: Vec3[] = Array.from({ length: N }, (_, i) => {
  const p = curve.getPointAt(i / N)
  return toBlockout({ x: p.x, y: p.y, z: p.z })
})
const secondsAt = (i: number) => profile.findIndex((s) => s >= (i / N) * table.length) / 10

describe('the gym blockout', () => {
  it('scales the hall to landmark size, inside the other worlds\' extents (≈ 2000–5200 units across)', () => {
    const length = toWorld({ x: HALL.w, y: 0, z: 0 }).x - toWorld({ x: 0, y: 0, z: 0 }).x
    expect(length).toBeGreaterThanOrEqual(2000)
    expect(length).toBeLessThanOrEqual(5200)
    expect(toWorld({ x: 0, y: HALL.h, z: HALL.d }).y / (HALL.h * GYM_SCALE)).toBe(1)
  })

  it('round-trips blockout ↔ world', () => {
    const p = { x: 12.5, y: -2, z: 33 }
    const back = toBlockout(toWorld(p))
    expect(Math.hypot(back.x - p.x, back.y - p.y, back.z - p.z)).toBeLessThan(1e-9)
  })

  it('reads every piece into finite boxes', () => {
    const bad = BLOCKOUT_BOXES.filter((b) => ![b.minA, b.maxA, b.minF, b.maxF, b.minY, b.maxY].every(Number.isFinite) || b.minA > b.maxA || b.minF > b.maxF || b.minY > b.maxY)
    expect(bad.map((b) => b.id)).toEqual([])
    expect(BLOCKOUT_BOXES.length).toBeGreaterThan(40)
  })
})

describe('the gym track', () => {
  it("lands every storyboard beat on its second (±0.5 s), riding its mechanics' stops (#700)", () => {
    const beats = GYM_TRACK.rideV2?.beats ?? []
    expect(beats.length).toBeGreaterThanOrEqual(7)
    for (const beat of beats) {
      const landed = profile.findIndex((s) => s >= beat.at * table.length) / 10
      expect(Math.abs(landed - beat.second), `beat at ${beat.second} s`).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS + 0.1)
    }
  })

  it('never passes through a blockout piece, the floor or the hall, and never through itself', () => {
    let pieces = Infinity
    let floor = Infinity
    let hall = Infinity
    for (const p of track) {
      for (const box of BLOCKOUT_BOXES) pieces = Math.min(pieces, distanceToBox(box, p))
      floor = Math.min(floor, p.y - floorAt(p.x, p.z))
      // The Training Area's cave opens off the east wall (z 0) under its roof: the ride runs through it (#700).
      const inCave = p.x > CAVE.minX && p.x < CAVE.maxX && p.y < CAVE.roof
      hall = Math.min(hall, p.x, HALL.w - p.x, inCave ? Infinity : p.z, HALL.d - p.z, HALL.h - p.y)
    }
    let self = Infinity
    const metresPerSample = table.length / GYM_SCALE / N
    const apart = Math.ceil(12 / metresPerSample)
    for (let i = 0; i < N; i += 2) {
      for (let j = i + apart; j < N && j <= i + N - apart; j += 2) {
        const a = track[i]
        const b = track[j]
        self = Math.min(self, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z))
      }
    }
    expect(pieces).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
    expect(floor).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
    expect(hall).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
    expect(self).toBeGreaterThanOrEqual(2 * RAIL_CLEARANCE)
  })

  it('keeps clear of everything the hall draws: railings, stairs, benches, props, holds (#695)', () => {
    const hall = buildHall()
    const hold = holdGeometry()
    const holds = hall.holds.matrices.map((m) => hold.clone().applyMatrix4(m))
    const nearest = meshClearance([hall.solid, hall.light, hall.glass, ...holds], RAIL_CLEARANCE)
    expect(nearest.distance, `nearest at ${JSON.stringify(nearest.at)}`).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
  })

  it('fits the car and rider inside the rail clearance', () => {
    expect((dims.railGauge + dims.railRadius) / GYM_SCALE).toBeLessThan(RAIL_CLEARANCE)
    expect(dims.eyeHeight / GYM_SCALE).toBeLessThan(RAIL_CLEARANCE)
  })

  it('forks the V8 route (#702) off the run across the hall to Alaska, clear of the blockout, the floor, the hall and the rest of the track', () => {
    const junction = buildJunction(curve, GYM_TRACK.mechanics!.find((m): m is JunctionMechanic => m.kind === 'junction')!)
    const branch = Array.from({ length: 801 }, (_, i) => toBlockout(junction.branch.getPointAt(i / 800)))
    let pieces = Infinity
    let floor = Infinity
    let hall = Infinity
    let apart = 0
    let others = Infinity
    const margin = 0.03
    const rest = track.filter((_, i) => i / N < junction.from - margin || i / N > junction.to + margin)
    branch.forEach((p, i) => {
      for (const box of BLOCKOUT_BOXES) pieces = Math.min(pieces, distanceToBox(box, p))
      floor = Math.min(floor, p.y - floorAt(p.x, p.z))
      hall = Math.min(hall, p.x, HALL.w - p.x, p.z, HALL.d - p.z, HALL.h - p.y)
      const m = toBlockout(curve.getPointAt(junction.from + ((junction.to - junction.from) * i) / 800))
      apart = Math.max(apart, Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z))
      for (const q of rest) others = Math.min(others, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))
    })
    expect(pieces).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
    expect(floor).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
    expect(hall).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
    expect(others).toBeGreaterThanOrEqual(2 * RAIL_CLEARANCE)
    // A real choice: the routes part by metres, not a wiggle.
    expect(apart).toBeGreaterThan(5)
    // Both ways fall between the burst out of the cave and the wall ride's beat.
    const forkSeconds = secondsAt(Math.round(junction.from * N))
    const mergeSeconds = secondsAt(Math.round(junction.to * N))
    expect(forkSeconds).toBeGreaterThan(19)
    expect(mergeSeconds).toBeLessThan(23)
    // The switch sign stands clear of everything solid, on the branch's side.
    const sign = toBlockout(switchPose(curve, junction, dims.eyeHeight).position)
    let signClear = Infinity
    for (const box of BLOCKOUT_BOXES) signClear = Math.min(signClear, distanceToBox(box, sign))
    expect(signClear).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
  })

  it('threads the Arch: through its opening, clear of the legs and soffit', () => {
    const passage = track.filter((p) => Math.abs(archAxial(p)) <= ARCH.depth / 2 && archOpeningClearance(p) > -ARCH.width)
    expect(passage.length * (table.length / GYM_SCALE / N)).toBeGreaterThan(ARCH.depth - 0.5)
    expect(Math.min(...passage.map(archOpeningClearance))).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
  })

  it('rolls upside down over the Flame, clear of its flared footprint (#700)', () => {
    const up = new THREE.Vector3()
    let inverted = 0
    let lowest = Infinity
    for (let i = 0; i < N; i++) {
      const p = track[i]
      if (Math.abs(p.x - FLAME.centre.x) > FLAME.halfX || Math.abs(p.z - FLAME.centre.z) > FLAME.halfZ) continue
      lowest = Math.min(lowest, p.y)
      if (seatUp(curve, i / N, up).y < -0.9) inverted++
    }
    expect(inverted).toBeGreaterThan(0)
    expect(lowest - FLAME.top).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
  })

  it("passes the rider's eye a near miss under the Arch's lintel, measured (#700)", () => {
    const box = {
      min: toWorld({ x: ARCH.centre.x - ARCH.width / 2, y: ARCH.height, z: ARCH.centre.z - ARCH.depth / 2 }),
      max: toWorld({ x: ARCH.centre.x + ARCH.width / 2, y: ARCH.height + 2, z: ARCH.centre.z + ARCH.depth / 2 }),
    }
    const near = eyeClearance(curve, box, dims.eyeHeight) / GYM_SCALE
    expect(near).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
    expect(near).toBeLessThan(1.2)
  })

  it("lands a head-chopper beat under the Arch's lintel in the run's first seconds (#926)", () => {
    const underArch = (GYM_TRACK.rideV2?.beats ?? []).filter((beat) => {
      const p = toBlockout(curve.getPointAt(beat.at))
      return Math.abs(archAxial(p)) <= ARCH.depth / 2 && archOpeningClearance(p) > 0
    })
    expect(underArch.map((beat) => beat.second)).toEqual([2])
  })

  it('takes the on-ride photo in the run, the rider upright (#701)', () => {
    const photo = GYM_TRACK.photo ?? -1
    const i = Math.round((distanceAtT(table, photo) / table.length) * N)
    expect(photo).toBeGreaterThan(0)
    expect(seatUp(curve, photo, new THREE.Vector3()).y).toBeGreaterThan(0.9)
    expect(secondsAt(i)).toBeLessThan(RUN_SECONDS)
  })

  it("tours the hall into the seat in the station clear of every piece, riding the track's turn in (#659, #675, #700)", () => {
    const { hero } = gym
    expect(hero.approach).toBeGreaterThan(0)
    const seat = curve.getPointAt(0).clone()
    seat.y += dims.eyeHeight
    const seatDir = curve.getTangentAt(0).clone()
    const tour = buildIntroTour({
      curve, table, seatT: 0, eyeHeight: dims.eyeHeight, trackScale: dims.trackScale, hero, heroGround: hero.ground ?? 0, ground: gymFloor, bounds: gym.bounds,
    })
    const pos = { x: 0, y: 0, z: 0 }
    const dir = { x: 0, y: 0, z: 0 }
    let pieces = Infinity
    let floor = Infinity
    for (let i = 0; i <= 1000; i++) {
      tourPose(tour, i / 1000, seat, seatDir, pos, dir)
      const p = toBlockout(pos)
      for (const box of BLOCKOUT_BOXES) pieces = Math.min(pieces, distanceToBox(box, p))
      floor = Math.min(floor, p.y - floorAt(p.x, p.z))
    }
    expect(pieces).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
    expect(floor).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
  })

  it("rides the Training Area's cave dark (#752): fully dark only under its roof, from the storyboard's ~15 s", () => {
    expect(GYM_TRACK.darkSections).toHaveLength(1)
    const [cave] = GYM_TRACK.darkSections!
    expect(cave.ramp).toBeGreaterThan(0)
    expect(cave.to - cave.from).toBeGreaterThan(4 * cave.ramp)
    // Every point between the ramps is inside the cave's walls, below its roof.
    const outside: number[] = []
    for (let i = 0; i < N; i++) {
      if (darkSectionDepth(GYM_TRACK.darkSections, i / N) < 1) continue
      const p = track[i]
      if (p.x < CAVE.minX || p.x > CAVE.maxX || p.y > CAVE.roof) outside.push(i / N)
    }
    expect(outside).toEqual([])
    // In after the airtime hill, out before the run at Alaska.
    const from = secondsAt(cave.from * N)
    const to = secondsAt(cave.to * N)
    expect(from).toBeGreaterThan(12)
    expect(from).toBeLessThan(16)
    expect(to - from).toBeGreaterThan(2)
    expect(to).toBeLessThan(20)
  })

  /** The Medusa placed as `Medusa.tsx` does; `head(slot, f)` is a snake's head (world) at `f` of its strike, struck at the eye. */
  const medusaAt = (lean: number, duck: number) => {
    const hub = new THREE.Vector3(...MEDUSA_HUB)
    const facing = new THREE.Vector3(STAR.facing.x, 0, STAR.facing.z).normalize()
    const place = { y: 0, z: 0, scale: 1, pitch: 0 }
    bodyPlacement(10, lean, duck, place)
    const root = new THREE.Object3D()
    root.rotation.order = 'YXZ'
    root.scale.setScalar(place.scale * MEDUSA_SIZE)
    root.position.copy(hub).addScaledVector(facing, place.z * MEDUSA_SIZE)
    root.position.y += place.y * MEDUSA_SIZE
    const eyeLocal = new THREE.Vector3()
    const toEye = new THREE.Vector3()
    const head = new THREE.Vector3()
    const points = new Float32Array((SNAKE.segments + 1) * 3)
    const n = SNAKE.segments * 3
    const by = new THREE.Vector3()
    return {
      root,
      face(eye: THREE.Vector3) {
        toEye.subVectors(eye, hub)
        root.rotation.set(place.pitch, Math.atan2(facing.x, facing.z) + yawToward(toEye.x * facing.z - toEye.z * facing.x, toEye.x * facing.x + toEye.z * facing.z), 0)
        root.updateMatrixWorld()
        root.worldToLocal(eyeLocal.copy(eye))
      },
      head(s: SnakeSlot, f: number) {
        toEye.set(eyeLocal.x - s.root[0], eyeLocal.y - s.root[1], eyeLocal.z - s.root[2]).normalize()
        laySnake(s, f * s.period - s.offset, 1, true, [toEye.x, toEye.y, toEye.z], points)
        return head.set(points[n], points[n + 1], points[n + 2]).applyMatrix4(root.matrixWorld)
      },
      /** `head`, leant into `camera`'s narrow view, once it has settled there. */
      leantHead(s: SnakeSlot, f: number, camera: THREE.Camera) {
        root.worldToLocal(this.head(s, f))
        return head.add(leanIntoView(head, eyeLocal, root, camera, SNAKE_LEAN.most * s.length, by)).applyMatrix4(root.matrixWorld)
      },
    }
  }

  it('climbs Alaska to just under the roof trusses, jumps to the Shield and drops into the pit (#700)', () => {
    const top = Math.max(...track.map((p) => p.y))
    expect(top + dims.eyeHeight / GYM_SCALE).toBeLessThan(TRUSS_UNDERSIDE - RAIL_CLEARANCE)
    expect(top).toBeGreaterThan(TRUSS_UNDERSIDE - 2.5)
    expect(GYM_TRACK.mechanics?.map((m) => m.kind)).toEqual(['station', 'junction', 'jumpGap', 'dropTrack'])
  })

  /** The rider's view 0.1·`k` s from GO: the eye and the coaster camera's axes, as the star and crown tests see it. */
  const view = (() => {
    const look = { x: 0, y: 0, z: 0 }
    const v = { eye: new THREE.Vector3(), forward: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3() }
    const ahead = new THREE.Vector3()
    const to = new THREE.Vector3()
    const phone = new THREE.PerspectiveCamera(fovForAspect(BASE_VERTICAL_FOV, 390 / 844), 390 / 844, 1, 1e5)
    return {
      at(k: number) {
        const s = profile[k] % table.length
        const t = s / table.length
        v.eye.copy(curve.getPointAt(t))
        v.eye.y += dims.eyeHeight
        ahead.copy(curve.getPointAt(tAtLoopDistance(table, s + LOOK_AHEAD_UNITS * dims.trackScale)))
        ahead.y += dims.eyeHeight
        ahead.sub(v.eye).normalize()
        lookAheadDirection(curve.getTangentAt(t).clone(), ahead, look)
        v.forward.set(look.x, look.y, look.z)
        v.right.crossVectors(v.forward, THREE.Object3D.DEFAULT_UP).normalize()
        v.up.crossVectors(v.right, v.forward)
        return v.eye
      },
      /** The ride review's upright phone (`--phone`, 390x844) from here. */
      phone() {
        phone.position.copy(v.eye)
        phone.lookAt(to.copy(v.eye).add(v.forward))
        phone.updateMatrixWorld()
        return phone
      },
      /** In the narrowest view (narrow screens only widen it vertically). */
      sees(p: { x: number; y: number; z: number }) {
        to.set(p.x, p.y, p.z).sub(v.eye)
        const depth = to.dot(v.forward)
        const across = Math.atan2(to.dot(v.right), depth) * DEG
        const vertical = Math.atan2(to.dot(v.up), depth) * DEG
        return depth > 0 && Math.abs(across) <= MIN_HORIZONTAL_FOV / 2 && Math.abs(vertical) <= VERTICAL_HALF_FOV
      },
      /** How far off the middle of the ride review's 16:9 view (NDC, the larger axis): what its `boss aim` counts as central. */
      centre(p: { x: number; y: number; z: number }) {
        to.set(p.x, p.y, p.z).sub(v.eye)
        const depth = to.dot(v.forward)
        const half = Math.tan((VERTICAL_HALF_FOV * Math.PI) / 180)
        return depth > 0 ? Math.max(Math.abs(to.dot(v.right) / depth / (half * REVIEW_ASPECT)), Math.abs(to.dot(v.up) / depth / half)) : Infinity
      },
    }
  })()

  it("grinds to a crawl while the Medusa's stone holds the rails, from 49.5 to 54 s (#1627)", () => {
    const pace = (a: number, b: number) => (profile[Math.round(b * 10)] - profile[Math.round(a * 10)]) / (b - a)
    const crawl = pace(STONE_CRAWL.from + 0.5, STONE_CRAWL.to - 0.5)
    expect(crawl, 'crawl vs the serpentine before it').toBeLessThan(0.3 * pace(42, STONE_CRAWL.from - 1))
    expect(crawl, 'crawl vs the serpentine after it').toBeLessThan(0.3 * pace(STONE_CRAWL.to + 1, STONE_CRAWL.resume))
    expect(crawl).toBeGreaterThan(0)
    expect(GYM_TRACK.rideV2?.beats?.some((b) => b.second === STONE_CRAWL.resume)).toBe(true)
  })

  it('comes out of the helix facing the star as the Medusa rises, and keeps her in view to the run\'s end (#926)', () => {
    const at = getLevelConfig('level6')!.boss!.at
    const star = toWorld(STAR.centre)
    // Every tenth of a second from her rise to the end of the run: the finale is her fight.
    const unseen: number[] = []
    for (let k = at * 10; k <= RUN_SECONDS * 10; k++) {
      view.at(k)
      if (!view.sees(star)) unseen.push(k / 10)
    }
    expect(unseen, 'seconds the star is off screen').toEqual([])
  })

  it("holds the Medusa's crown snake, her last phase ducked, in view for the run at her (#856)", () => {
    const at = getLevelConfig('level6')!.boss!.at
    const crown = SNAKE_SLOTS[SNAKE_SLOTS.length - 1]
    const medusa = medusaAt(0, 1)
    const unseen: string[] = []
    for (let k = at * 10; k <= (at + CROWN_IN_VIEW_SECONDS) * 10; k++) {
      medusa.face(view.at(k))
      // Swaying and rearing back, the strike cycle up to its lunge (struck at the rider it fills the view for a moment).
      for (let f = 0; f < SNAKE.strikeAt; f += 0.05) {
        if (!view.sees(medusa.head(crown, f))) unseen.push(`${k / 10} s, ${f.toFixed(2)} of its strike`)
      }
    }
    expect(unseen, 'moments the crown snake is off screen').toEqual([])
  })

  it("holds the Medusa's stare snakes, leant out, in the middle of the view through her stare (#2032)", () => {
    const stare = SNAKE_SLOTS.filter((s) => s.phase === 2)
    const medusa = medusaAt(1, 0)
    const off: string[] = []
    for (let k = STARE_SECONDS[0] * 10; k <= STARE_SECONDS[1] * 10; k++) {
      medusa.face(view.at(k))
      for (let f = 0; f < SNAKE.strikeAt; f += 0.05) {
        for (const s of stare) {
          const c = view.centre(medusa.head(s, f))
          if (c > AIM_CENTRAL) off.push(`${k / 10} s, ${f.toFixed(2)} of its strike: ${c.toFixed(2)}`)
        }
      }
    }
    expect(off, 'moments a stare snake is out of the middle of the view').toEqual([])
  })

  it("holds each of the Medusa's later snakes in an upright phone's view, however late it is shot (#2315)", () => {
    const later = SNAKE_SLOTS.filter((s) => s.phase === 1 || s.phase === 2)
    const medusa = medusaAt(1, 0)
    const off: string[] = []
    let unleant = 0
    for (let k = PHONE_FIGHT_SECONDS[0] * 10; k <= PHONE_FIGHT_SECONDS[1] * 10; k++) {
      medusa.face(view.at(k))
      const phone = view.phone()
      const across = (p: THREE.Vector3) => Math.abs(p.project(phone).x)
      for (let f = 0; f < SNAKE.strikeAt; f += 0.05) {
        for (const s of later) {
          if (across(medusa.head(s, f)) > 1) unleant++
          const leant = across(medusa.leantHead(s, f, phone))
          if (leant > 1) off.push(`${k / 10} s, slot ${SNAKE_SLOTS.indexOf(s)}, ${f.toFixed(2)} of its strike: ${leant.toFixed(2)}`)
        }
      }
    }
    expect(unleant, 'the same moments without the lean').toBeGreaterThan(100)
    expect(off, 'moments a snake is off the side of the screen').toEqual([])
  })

  it("holds the Medusa's whole face in an upright phone's picture while the serpentine swings off her, only because she cranes across (#2950)", () => {
    const { at, radii } = MEDUSA_BUST.head
    const face = new THREE.Vector3()
    const away = { still: 0, craned: 0 }
    // From her rise's end to before her stare: risen, then lunging, then leant out.
    for (const [from, to, lean, lunge] of [[42, 43.5, 0, 0], [43.5, 45.5, 0, MEDUSA_CRANE.lunge], [46.5, 49, 1, 0]]) {
      const out = MEDUSA_BODY.out + MEDUSA_RISE.leanOut * lean + lunge
      for (let k = from * 10; k <= to * 10; k++) {
        const eye = view.at(k)
        const phone = view.phone()
        const halfWidth = 1 / phone.projectionMatrix.elements[0]
        const edge = (across: number) => {
          face.set(MEDUSA_HUB[0] + (STAR.facing.x * out + STAR.facing.z * across) * MEDUSA_SIZE, MEDUSA_HUB[1] + (at[1] + MEDUSA_RISE.leanUp * lean) * MEDUSA_SIZE, MEDUSA_HUB[2] + (STAR.facing.z * out - STAR.facing.x * across) * MEDUSA_SIZE)
          const distance = face.distanceTo(eye) / MEDUSA_SIZE
          return { distance, x: face.project(phone).x, half: radii[0] / distance / halfWidth }
        }
        const still = edge(0)
        const craned = edge(craneAcross(still.x, still.distance, halfWidth))
        if (Math.abs(still.x) + still.half > 1) away.still++
        if (Math.abs(craned.x) + craned.half > 1) away.craned++
      }
    }
    expect(away.still, 'tenths of a second her face is cut off without it').toBeGreaterThan(10)
    expect(away.craned, 'tenths of a second her face is cut off').toBe(0)
  })

  it("keeps the rails off the Medusa's eyes for her whole fight on a wide view (#3204)", () => {
    const rails = buildTrackGeometry(curve, table, dims, 1600, [1, 1, 1], [1, 1, 1])
    const index = rails.index!.array
    const at = rails.attributes.position
    const near: THREE.Vector3[][] = []
    for (let i = 0; i < index.length; i += 3) {
      if (Math.hypot(at.getX(index[i]) - MEDUSA_HUB[0], at.getZ(index[i]) - MEDUSA_HUB[2]) > 1500) continue
      near.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(at, index[i + k])))
    }
    const target = new THREE.Vector3()
    const hit = new THREE.Vector3()
    const ray = new THREE.Ray()
    const covered: number[] = []
    for (let k = 420; k <= 560; k += 10) {
      const medusa = medusaAt(k >= 445 && k < 530 ? 1 : 0, k < 530 ? 0 : 1)
      const eye = view.at(k)
      medusa.face(eye)
      let hidden = 0
      for (const side of [-1, 1]) {
        for (const [x, y] of [[0, 0], [-9, 0], [9, 0], [0, 6], [0, -6]]) {
          target.set(side * 28 + x, 42 + y, 62).applyMatrix4(medusa.root.matrixWorld)
          ray.set(eye, target.clone().sub(eye).normalize())
          if (near.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(eye) < target.distanceTo(eye))) hidden++
        }
      }
      if (hidden > 2) covered.push(k / 10)
    }
    expect(covered, 'seconds a rail hides more than a fifth of her eyes').toEqual([])
  })

  it("keeps the rails and the camera clear of the Medusa's bust from her rise to the run's end, leant out, ducked, craning across, lunging or looming", () => {
    /** Kept between her bust and the rails or the rider's eye, in her own units (world / `MEDUSA_SIZE`). */
    const MARGIN = 20
    const from = getLevelConfig('level6')!.boss!.at
    const local: [number, number, number] = [0, 0, 0]
    let worst = Infinity
    // Risen, leant out (her second phase), ducked back (her last), and lunging on a phone, where she also cranes either way.
    // Lunged or looming she is held only to the rails the car rides until well after she has drawn back: her curls reach over the ride's end.
    const { most, lunge } = MEDUSA_CRANE
    const lunged = from + MEDUSA_CRANE.lungeAt[1] + 10
    const poses = [[0, 0, 0, RUN_SECONDS], [1, 0, 0, RUN_SECONDS], [0, MEDUSA_RISE.duck, 0, RUN_SECONDS], [0, 0, lunge, lunged]]
      .flatMap((pose) => [-most, 0, most].map((across) => [...pose, across]))
      .concat([0, 1].map((lean) => [lean, 0, MEDUSA_LOOM.out, from + MEDUSA_LOOM.at[1] + 3, 0]))
    for (const [lean, drop, forward, until, across] of poses) {
      const out = MEDUSA_BODY.out + MEDUSA_RISE.leanOut * lean + forward
      const pitch = MEDUSA_RISE.leanPitch * lean
      for (let k = from * 10; k <= until * 10; k++) {
        const p = curve.getPointAt((profile[k] % table.length) / table.length)
        for (const lift of [0, dims.eyeHeight]) {
          // Into her root's frame (her own units, `MEDUSA_SIZE`): x across, z out of the star, y up; then her turn towards the rider, then her lean.
          const dx = (p.x - MEDUSA_HUB[0]) / MEDUSA_SIZE
          const dz = (p.z - MEDUSA_HUB[2]) / MEDUSA_SIZE
          const x = dx * STAR.facing.z - dz * STAR.facing.x - across
          const z = dx * STAR.facing.x + dz * STAR.facing.z - out
          const y = (p.y + lift - MEDUSA_HUB[1]) / MEDUSA_SIZE + drop - MEDUSA_RISE.leanUp * lean
          const yaw = yawToward(x + across, z + out)
          const xr = x * Math.cos(yaw) - z * Math.sin(yaw)
          const zr = x * Math.sin(yaw) + z * Math.cos(yaw)
          local[0] = xr
          local[1] = y * Math.cos(pitch) + zr * Math.sin(pitch)
          local[2] = -y * Math.sin(pitch) + zr * Math.cos(pitch)
          worst = Math.min(worst, bustClearance(local, MARGIN))
        }
      }
    }
    expect(worst).toBeGreaterThan(1)
  })
})
