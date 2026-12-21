import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_DEFEAT_BURST_OFFSETS, BOSS_DEFEAT_DEATH_STYLE, SNOWBALL_DEATH_STYLE, SNOW_BURST_DEATH_STYLE, YETI_PART_DEATH_STYLE, scaleDeathStyle } from '@/effects/deathStyles'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import type { HeightFunction } from '@/utils/terrainNoise'
import { AURORA_DEFAULT_INTENSITY, AURORA_INTENSITY_EVENT } from '@/levels/environments/biomes/arctic/aurora'
import { SNOWBALL_SPLAT_EVENT } from '@/ui/hud/SnowSplat'
import { breakCombo } from '@/combat/comboRuntime.hot'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { setLimb } from './bossLimbs'
import { currentPhase, isExposed, weakPointHp, type WeakPointSpec } from './bossModel'
import { YETI, YETI_SNOWBALL } from './bossSpecs'
import {
  SNOWBALL_GEO, SNOWBALL_MAT, TRAIN_CAR_GEO, TRAIN_CAR_MAT, YETI_BODY_GEO, YETI_CHEST_EXPOSED_MAT, YETI_CHEST_GEO, YETI_CHEST_MAT, YETI_FIST_GEO,
  YETI_FUR_MAT, YETI_HEAD_GEO, YETI_LIMB_GEO, YETI_MOUTH_GEO, YETI_MOUTH_OFFSET,
} from './yetiAssets'
import { approachAngle, firstSlot, leadLook, pickPerch, pickSeenPerch, type Perch, type PerchInput } from './scorpionMotion.hot'
import { aimAtRider } from './bossAim.hot'
import { inWindow, needsRelocate, timeToWindow, windowAmount } from './bossCycle.hot'
import {
  YETI_FRAME, YETI_PERCH, YETI_RISE, YETI_STAND, YETI_LAST_ROAR, YETI_REEL_S, YETI_ROAM, YETI_ROAR, YETI_THROW, THROW_S, chestRetracted, heldRoarT, elbowPose, fistPose, lopeAt, restingFistsInSight,
  frameCeiling, openingRoarT, ridgeFit, opensWithThrow, riseOffset, throwArmAlive, throwSwing, toppleAngle, toppleSink, type Lope,
} from './yetiMotion.hot'
import type { Point3 } from './bossProjectile.hot'
import { useBossProjectiles, type BossProjectileKind } from './bossProjectiles'
import { YETI_BODY } from './bossBodies'
import {
  YETI_BOARD, boardClimb, boardHit, boardLand, boundAt, carAhead, carLoad, climbing, createBoard, landJolt, pointAtLoopDistance, seatOf, stagger,
  toppleAside, type Bound, type Topple,
} from './yetiBoard.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { distanceAtT } from '@/track/arcLength.hot'
import { e2eBoss, isE2E } from '@/testing/e2eState'

const B = YETI_BODY
const FISTS = ['fist-l', 'fist-r'] as const
const FIST_SIDE = [1, -1] as const
const TURN_TAU = 0.5
const AURORA_ROAR = 2.6
const PUFF_EVERY_S = 0.5
const RISE_TRAUMA = [0.3, 450] as const
const LAND_TRAUMA = [0.12, 250] as const
const SPLAT_TRAUMA = [0.25, 300] as const
const FALL_TRAUMA = [0.7, 900] as const
const EXIT_SECONDS = YETI_RISE.toppleS + YETI_RISE.sinkS + 0.5
/** Its defeat confetti aboard, at its size on the car: full size the bursts flew past the rider as slabs (#2122). */
const ABOARD_BURST = scaleDeathStyle(BOSS_DEFEAT_DEATH_STYLE, YETI_BOARD.scale)

const _cam = new THREE.Vector3()
const _p = new THREE.Vector3()
const _burstAt = new THREE.Vector3()
const _ndc = new THREE.Vector3()
const _car = new THREE.Object3D()
const _at: Point3 = { x: 0, y: 0, z: 0 }
const _ahead: Point3 = { x: 0, y: 0, z: 0 }
const _now: Point3 = { x: 0, y: 0, z: 0 }
const _later: Point3 = { x: 0, y: 0, z: 0 }
const BOARD_TRAUMA = [0.5, 450] as const
const KNOCK_TRAUMA = [0.15, 200] as const
const _heading = { yaw: 0, pitch: 0 }

/** Car `car` (fractional between two) `rideS` + its distance ahead along the track: its middle in `_at`, its heading (yaw) and pitch. */
function placeOnTrain(track: BossProps['track'], rideS: number, car: number): { yaw: number; pitch: number } {
  const d = rideS + carAhead(car)
  pointAtLoopDistance(track, d, _at)
  pointAtLoopDistance(track, d + 2, _ahead)
  const dx = _ahead.x - _at.x
  const dz = _ahead.z - _at.z
  _heading.yaw = Math.atan2(dx, dz)
  _heading.pitch = -Math.atan2(_ahead.y - _at.y, Math.hypot(dx, dz))
  return _heading
}

/**
 * The train's cars ahead of the rider's seat, on the track by ride distance; the one the Yeti stands on (`seat`, -1 off the
 * train) sinks under its weight and rocks; the front car slams down `jolt` more as it lands there.
 */
function placeTrain(cars: THREE.InstancedMesh, track: BossProps['track'], rideS: number, seat: number, jolt: number, age: number): void {
  for (let c = 0; c < YETI_BOARD.cars; c++) {
    const h = placeOnTrain(track, rideS, c)
    const load = seat < 0 ? 0 : carLoad(seat, c)
    _car.position.set(_at.x, _at.y - YETI_BOARD.dip * load - (c === 0 ? jolt : 0), _at.z)
    _car.rotation.set(h.pitch, h.yaw, YETI_BOARD.rock * load * Math.sin(age * 6), 'YXZ')
    _car.updateMatrix()
    cars.setMatrixAt(c, _car.matrix)
  }
  cars.instanceMatrix.needsUpdate = true
}

/**
 * Its raised fists (where it roars and winds up, the highest it is shot at) at most `top` up the frame (1 is the top edge)
 * and `side` across it from the middle, its fists at rest in sight of the rider's eye (the lowest; wading, #2005), for the
 * camera as it is now: a ridge behind a valley wall, or one up a wall over the rider, is passed over for one in view (#937).
 * Measured at its full size: a ridge is picked and held as before, and it stands smaller there only to keep its crown in the
 * frame (`YETI_FRAME`, #2172); measured at that size, a ridge it shrank on read as lost and it loped off the frame in the turn at 41 s.
 * With `later` (the rider's eye `YETI_ROAM.sightAhead` on down the track), its resting fists must be clear of the snow from
 * there too: in level 4's turn at 41 s a ridge in sight as it was picked went behind the valley wall as the car came round (#2179).
 * Each resting fist is judged at `scale` (#2192): `live` names the fists that count, and `all` wants every one clear, else any.
 */
function inFrame(
  camera: THREE.Camera, groundFn: HeightFunction, x: number, z: number, cap: number, top: number, side: number, nearer = 0, later: Point3 | null = null,
  scale: number = YETI_FRAME.minScale, live = 3, all = false,
): boolean {
  const feet = Math.min(groundFn(x, z) - YETI_STAND.wade, cap)
  const raised = feet + YETI_STAND.scale * YETI_BODY.fistRoar[1]
  const rest = feet + YETI_STAND.scale * YETI_BODY.fistRest[1]
  if (!onFrame(camera, x, raised, z, top, side)) return false
  // As the rider `nearer` would see it: that much nearer along the same line (at or past the eye, never in frame).
  const k = nearer / Math.hypot(x - _cam.x, z - _cam.z)
  return (nearer <= 0 || onFrame(camera, x + (_cam.x - x) * k, raised, z + (_cam.z - z) * k, YETI_ROAM.holdTop, Infinity))
    && fistsSeen(groundFn, _cam, x, rest, z, scale, live, all)
    && (later === null || fistsSeen(groundFn, later, x, rest, z, scale, live, all))
}

/** Whether the snow leaves all, or any, of its `live` fists (a `restingFistsInSight` mask) in sight from `eye`. */
function fistsSeen(groundFn: HeightFunction, eye: Point3, x: number, fistY: number, z: number, scale: number, live: number, all: boolean): boolean {
  const seen = restingFistsInSight(groundFn, eye.x, eye.y, eye.z, x, fistY, z, scale, live === 3 ? 0 : 1) & live
  return all ? seen === live : seen !== 0
}

/** Whether a point stands in front of the camera, at most `top` up the frame and `side` across it from the middle (NDC). */
function onFrame(camera: THREE.Camera, x: number, y: number, z: number, top: number, side: number): boolean {
  _ndc.set(x, y, z).project(camera)
  return _ndc.z <= 1 && _ndc.y <= top && Math.abs(_ndc.x) <= side
}

const _fit = { scale: 1 }

function snowBurst(x: number, y: number, z: number, trauma: readonly [number, number]) {
  getExplosionPool()?.explode(_p.set(x, y, z), SNOW_BURST_DEATH_STYLE)
  eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
}

const SNOWBALLS: BossProjectileKind = {
  flight: YETI_THROW,
  score: YETI_SNOWBALL.score,
  label: YETI_SNOWBALL.label,
  radius: YETI_SNOWBALL.radius,
  deathStyle: SNOWBALL_DEATH_STYLE,
  spin: { x: 4, xPerSlot: 1, y: 3, yPerSlot: 0.5 },
  passTrauma: SPLAT_TRAUMA,
  onPass: (side) => {
    eventBus.emit(SNOWBALL_SPLAT_EVENT, side)
    breakCombo()
  },
}

/** Antarctica finale: shoot its fists to stop the throws, then its chest while it roars; a snowball shot down is a bonus kill, one let by breaks the combo. */
export default function Yeti(props: BossProps) {
  const { id, track, groundFn, active } = props
  const camera = useThree((s) => s.camera)
  const limbsRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.Group>(null)
  const mouthRef = useRef<THREE.Mesh>(null)
  const carsRef = useRef<THREE.InstancedMesh>(null)
  const balls = useBossProjectiles(id, SNOWBALLS)

  const sim = useMemo(
    () => ({
      heading: new THREE.Vector3(),
      headed: false,
      perch: { x: 0, z: 0, slot: 0, sign: 1 } as Perch,
      /** Where it lays its slots: the rider's look turned on into the turn it is in (`leadLook`). */
      lead: { x: 0, z: -1, sign: 1 as 1 | -1 },
      placed: false,
      anchorX: 0,
      anchorZ: 0,
      holdStart: 0,
      /** Last game age its chest was in the rider's look and sight (or it was on its way to a new ridge). */
      seenAt: 0,
      /** Its weak points' hp last frame: a hit since means the rider has it in sight, whatever its head height says. */
      hp: 0,
      /** When its chest last took a hit, for `heldRoarT`. */
      chestHp: 0,
      chestHitAt: -Infinity,
      /** How far up the frame `input.seen` lets its raised fists stand (one of `YETI_ROAM.pickTops`): the last ridge's, once picked. */
      top: 1 as number,
      /** How much nearer the rider may come before its head must still stand under `holdTop` (`YETI_ROAM.closeIn` while picking). */
      closeIn: 0 as number,
      /** Whether `input.seen` also wants its resting fists clear of the snow from where the rider will be (`YETI_ROAM.sightAhead`). */
      later: false,
      /** Its live fists (a `restingFistsInSight` mask), and whether `input.seen` wants all of them clear of the snow or any one (#2192). */
      live: 3,
      allFists: true,
      lopeStart: -1,
      fromX: 0,
      fromZ: 0,
      lope: { t: 0, lift: 0 } as Lope,
      yaw: 0,
      roarEpoch: 0,
      roaring: false,
      lastPhase: false,
      throwArm: -1,
      /** The highest its feet stand this fight: `YETI_STAND.underEye` under the rider's eye as it rises (#2005). */
      feetCap: Infinity,
      /** Its last fist drawn in before its chest (`fistPose`'s `guard`), eased in once the other is beaten. */
      guard: 0,
      throwStart: 0,
      thrown: false,
      /** The throw in hand is its opening one, which holds the first roar back (`openingRoarT`). */
      opening: false,
      nextThrow: 0,
      nextArm: 0,
      nextSide: 1 as 1 | -1,
      throws: 0,
      tell: 0,
      nextPuff: 0,
      fell: false,
      fist: { x: 0, y: 0, z: 0 } as Point3,
      elbow: { x: 0, y: 0, z: 0 } as Point3,
      /** Where it stood last frame. */
      x: 0,
      y: 0,
      z: 0,
      /** The Yeti Boards (#1385): when its bound off the ridge began (-1 before; from `fromX/Y/Z`), and once it has landed on the train. */
      boardAt: -1,
      fromY: 0,
      landed: false,
      landedAt: -1,
      board: createBoard(),
      bound: { t: 0, lift: 0, scale: 1 } as Bound,
      /** Its roar windows aboard, counted as they open. */
      window: -1,
      /** Beaten aboard: where it went over the side from, and the side (the track's right at that car). */
      toppling: false,
      topple: { roll: 0, out: 0, drop: 0 } as Topple,
      fellSeat: 0,
      burst: false,
      /** The eased highest its crown may stand in the world, and the scale on its ridge that keeps it there (`YETI_FRAME`). */
      crownCeil: Infinity,
      /** The same at `YETI_FRAME.cutTop`, the most its crown may stand before it is cut off. */
      cutCeil: Infinity,
      standScale: YETI_STAND.scale as number,
    }),
    [],
  )

  const input = useMemo<PerchInput>(
    () => ({
      index: buildTrackIndex(track),
      avoid: [],
      camera: { x: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
      seen: (x, z) => inFrame(camera, groundFn, x, z, sim.feetCap, sim.top, YETI_ROAM.pickSide, sim.closeIn, sim.later ? _later : null, YETI_FRAME.minScale, sim.live, sim.allFists),
    }),
    [track, groundFn, camera, sim],
  )

  useEffect(() => () => {
    eventBus.emit(AURORA_INTENSITY_EVENT, AURORA_DEFAULT_INTENSITY)
    if (isE2E) e2eBoss.aboard = null
  }, [])

  /**
   * `repick` moves `sim.perch` to a clear ridge ahead; `lead` lays its slots ahead of the turn the rider is in (`leadLook`,
   * from the eased heading before this frame's aim), for the rise: level 4's Yeti rises as the helix lets out, and a ridge
   * picked on the look as it was then left the frame as the car came round, so it was lost and loped its first two
   * seconds (#937). Not for a lope: once the helix is behind, the eased heading's lag points at the turn just made.
   */
  const aim = useCallback(
    (dt: number, repick: boolean, lead = false) => {
      const lagX = sim.heading.x
      const lagZ = sim.heading.z
      aimAtRider(camera, _cam, sim, input, dt)
      if (!repick) return
      const lookX = input.forwardX
      const lookZ = input.forwardZ
      if (lead) {
        leadLook(sim.lead, lagX, lagZ, lookX, lookZ, sim.perch.sign)
        sim.perch.sign = sim.lead.sign
        input.forwardX = sim.lead.x
        input.forwardZ = sim.lead.z
      }
      const rideS = distanceAtT(track, rideProgress())
      pointAtLoopDistance(track, rideS, _now)
      pointAtLoopDistance(track, rideS + YETI_ROAM.sightAhead, _later)
      _later.y += _cam.y - _now.y
      let seen = false
      for (let c = 0; c < 6 && !seen; c++) {
        sim.closeIn = c % 2 === 0 ? YETI_ROAM.closeIn : 0
        sim.allFists = c < 2
        sim.later = c < 4
        for (let i = 0; i < YETI_ROAM.pickTops.length && !seen; i++) {
          sim.top = YETI_ROAM.pickTops[i]
          seen = pickSeenPerch(sim.perch, input, YETI_PERCH)
        }
      }
      sim.closeIn = 0
      sim.later = false
      if (!seen && !pickPerch(sim.perch, input, YETI_PERCH)) firstSlot(sim.perch, input, YETI_PERCH)
      input.forwardX = lookX
      input.forwardZ = lookZ
    },
    [camera, sim, input, track],
  )

  // The tell: snow puffs off the ridge it will climb (the aurora's flare is `YETI.tell.event`).
  const tell = useCallback(
    (dt: number) => {
      sim.tell += dt
      aim(dt, true)
      if (sim.tell >= sim.nextPuff) {
        sim.nextPuff += PUFF_EVERY_S
        getExplosionPool()?.explode(_p.set(sim.perch.x, groundFn(sim.perch.x, sim.perch.z) + 40, sim.perch.z), SNOW_BURST_DEATH_STYLE)
      }
    },
    [sim, aim, groundFn],
  )

  const move = useCallback(
    ({ root, parts, state, dt, age, sinceDefeat, retract, scaleHits }: BossFrame) => {
      const limbs = limbsRef.current
      const cars = carsRef.current
      const head = headRef.current
      const mouth = mouthRef.current
      if (!limbs || !head || !mouth || !cars) return
      const fighting = sinceDefeat < 0
      if (!fighting && !sim.burst) {
        // Its own defeat burst (not BossBase's `defeatBurst`), so it can shrink with it aboard; shared JS has no room (#2122).
        sim.burst = true
        const k = sim.landed ? YETI_BOARD.scale : 1
        root.getWorldPosition(_p)
        for (const o of BOSS_DEFEAT_BURST_OFFSETS) getExplosionPool()?.explode(_burstAt.copy(o).multiplyScalar(k).add(_p), sim.landed ? ABOARD_BURST : BOSS_DEFEAT_DEATH_STYLE)
      }
      aim(dt, false)

      const lastPhase = currentPhase(state) === 1
      // Its fists broken, it bounds off its ridge for the front car (#1385), and roars with its chest open once it has reeled (`YETI_REEL_S`).
      if (lastPhase && !sim.lastPhase) {
        sim.lastPhase = true
        sim.throwArm = -1
        sim.lopeStart = -1
        sim.boardAt = age
        sim.fromX = sim.x
        sim.fromY = sim.y
        sim.fromZ = sim.z
        sim.roarEpoch = age - YETI_LAST_ROAR.first + YETI_REEL_S
        eventBus.emit(CAMERA_TRAUMA_EVENT, RISE_TRAUMA[0], RISE_TRAUMA[1])
      }
      const boarding = sim.boardAt >= 0
      if (boarding && !sim.landed && age - sim.boardAt >= YETI_BOARD.boundS) {
        sim.landed = true
        sim.landedAt = age
        boardLand(sim.board, age)
        eventBus.emit(CAMERA_TRAUMA_EVENT, BOARD_TRAUMA[0], BOARD_TRAUMA[1])
      }
      if (sim.landed && fighting) boardClimb(sim.board, age)
      const chestHp = weakPointHp(state, 'chest')
      if (chestHp < sim.chestHp) {
        sim.chestHitAt = age
        if (sim.landed && fighting && boardHit(sim.board, sim.window, age)) eventBus.emit(CAMERA_TRAUMA_EVENT, KNOCK_TRAUMA[0], KNOCK_TRAUMA[1])
      }
      sim.chestHp = chestHp
      const roarT = openingRoarT(heldRoarT(lastPhase, age - sim.roarEpoch, age - sim.chestHitAt), sim.opening && sim.throwArm >= 0)
      sim.roarEpoch = age - roarT
      const roarW = lastPhase ? YETI_LAST_ROAR : YETI_ROAR
      const roaring = fighting && inWindow(roarW, roarT)
      if (roaring !== sim.roaring) {
        sim.roaring = roaring
        eventBus.emit(AURORA_INTENSITY_EVENT, roaring ? AURORA_ROAR : AURORA_DEFAULT_INTENSITY)
        // Aboard, each roar window knocks it back once (`boardHit`).
        if (boarding && roaring) sim.window += 1
      }
      // Aboard, its last stand, the chest stays open to the fall (#2172): shut a second between roars, the review's frame at 52 s had nothing to shoot.
      retract('chest', !sim.landed && chestRetracted(lastPhase, roarT))

      const leftAlive = weakPointHp(state, FISTS[0]) > 0
      const rightAlive = weakPointHp(state, FISTS[1]) > 0
      // Both fists stand in for its body once neither is left.
      sim.live = leftAlive === rightAlive ? 3 : leftAlive ? 1 : 2
      const hp = weakPointHp(state, FISTS[0]) + weakPointHp(state, FISTS[1]) + weakPointHp(state, 'chest')
      if (!sim.placed) sim.feetCap = camera.getWorldPosition(_cam).y - YETI_STAND.underEye
      if (!sim.placed) {
        sim.headed = false
        aim(0, true, true)
        sim.anchorX = sim.perch.x
        sim.anchorZ = sim.perch.z
        sim.holdStart = age
        sim.seenAt = age
      } else if (sim.lopeStart >= 0 || hp < sim.hp || inFrame(camera, groundFn, sim.anchorX, sim.anchorZ, sim.feetCap, Math.max(YETI_ROAM.holdTop, sim.top), YETI_ROAM.holdSide, 0, null, sim.standScale, sim.live)) {
        sim.seenAt = age
      }
      sim.hp = hp
      const lost = age - sim.seenAt >= YETI_ROAM.unseenS
      // The rider closing in will soon have its head over the top of the frame: on before it does, roar or not.
      // So will its crown, once it has shrunk to `leaveScale` to keep it in (#2179).
      const crowded = sim.placed && fighting && sim.lopeStart < 0 && sim.throwArm < 0 && (sim.standScale < YETI_FRAME.leaveScale
        || (age - sim.holdStart >= YETI_ROAM.unseenS && !inFrame(camera, groundFn, sim.anchorX, sim.anchorZ, sim.feetCap, YETI_ROAM.holdTop, YETI_ROAM.holdSide, YETI_ROAM.closeIn, null, sim.standScale, sim.live)))
      // A roar the rider can't see is no use: lost, it lopes on even through one.
      if (!boarding && sim.placed && fighting && sim.lopeStart < 0 && sim.throwArm < 0 && (lost || crowded || (!roaring && timeToWindow(roarW, roarT) > YETI_ROAM.lopeS))) {
        const dx = sim.anchorX - _cam.x
        const dz = sim.anchorZ - _cam.z
        const ahead = dx * sim.heading.x + dz * sim.heading.z
        const side = dz * sim.heading.x - dx * sim.heading.z
        if (lost || crowded || needsRelocate(YETI_ROAM, age - sim.holdStart, ahead, side)) {
          // Lost behind a wall or a turn: the eased heading still points the old way, so take the rider's look as it is now.
          if (lost) sim.headed = false
          aim(0, true)
          sim.fromX = sim.anchorX
          sim.fromZ = sim.anchorZ
          sim.anchorX = sim.perch.x
          sim.anchorZ = sim.perch.z
          sim.lopeStart = age
        }
      }

      let x = sim.anchorX
      let z = sim.anchorZ
      let lift = 0
      if (sim.lopeStart >= 0) {
        lopeAt(sim.lope, age - sim.lopeStart)
        x = sim.fromX + (sim.anchorX - sim.fromX) * sim.lope.t
        z = sim.fromZ + (sim.anchorZ - sim.fromZ) * sim.lope.t
        lift = sim.lope.lift
        if (age - sim.lopeStart >= YETI_ROAM.lopeS) {
          sim.lopeStart = -1
          sim.holdStart = age
          snowBurst(x, groundFn(x, z), z, LAND_TRAUMA)
        }
      }

      // Aboard, everything is placed by ride distance ahead of the rider's seat, so the moving car frames it.
      const rideS = distanceAtT(track, rideProgress())
      let y = 0
      let scale: number = fighting ? YETI_STAND.scale : sim.standScale
      // Its weak points are hit at this many times its drawn size.
      let hitK = 1
      let lean = 0
      let climb = 0
      let seat = -1
      let jolt = 0
      if (boarding && !fighting) {
        if (!sim.toppling) {
          sim.toppling = true
          sim.fellSeat = sim.landed ? seatOf(sim.board, age) : 0
        }
        // The base stays on the car it fell from as the train rolls on, so the rider sees the roll and the splash.
        const h = placeOnTrain(track, rideS, sim.fellSeat)
        const tp = toppleAside(sim.topple, sinceDefeat)
        x = _at.x + Math.cos(h.yaw) * tp.out
        z = _at.z - Math.sin(h.yaw) * tp.out
        const baseY = _at.y + YETI_BOARD.carTop - YETI_BOARD.dip
        y = baseY + (groundFn(x, z) - 2 - baseY) * tp.drop
        scale = sim.landed ? YETI_BOARD.scale : sim.bound.scale
      } else if (boarding && !sim.landed) {
        const b = boundAt(sim.bound, age - sim.boardAt, sim.standScale)
        placeOnTrain(track, rideS, 0)
        x = sim.fromX + (_at.x - sim.fromX) * b.t
        z = sim.fromZ + (_at.z - sim.fromZ) * b.t
        y = Math.max(sim.fromY + (_at.y + YETI_BOARD.carTop - sim.fromY) * b.t, groundFn(x, z)) + b.lift
        scale = b.scale
        // Its chest is hit at its true size on the ridge, growing to `hitScale` times it as it lands.
        hitK = 1 + (YETI_BOARD.hitScale - 1) * b.t
      } else if (boarding) {
        seat = seatOf(sim.board, age)
        jolt = landJolt(age - sim.landedAt)
        placeOnTrain(track, rideS, seat)
        x = _at.x
        z = _at.z
        y = _at.y + YETI_BOARD.carTop - YETI_BOARD.dip - jolt * carLoad(seat, 0)
        scale = YETI_BOARD.scale
        hitK = YETI_BOARD.hitScale
        climb = climbing(sim.board, age)
        lean = 0.5 * climb - 0.45 * stagger(sim.board, age)
      }

      const target = Math.atan2(_cam.x - x, _cam.z - z)
      if (!sim.toppling) sim.yaw = sim.placed ? approachAngle(sim.yaw, target, 1 - Math.exp(-dt / TURN_TAU)) : target
      const cy = Math.cos(sim.yaw)
      const sy = Math.sin(sim.yaw)
      // On the snow under its feet, not on a crest under its middle.
      const centre = groundFn(x, z)
      const ground = Math.max((centre + groundFn(x + 112 * cy, z - 112 * sy) + groundFn(x - 112 * cy, z + 112 * sy)) / 3, centre - 60)
      // Its rise's overshoot counts in the fit, so it doesn't climb over the top as it hauls itself up.
      if (!boarding) y = Math.min(ground - YETI_STAND.wade, sim.feetCap) + Math.max(0, riseOffset(age))
      // Whole in the frame (#2172): on a ridge, a lope or the bound, it stands smaller rather than put its crown over `YETI_FRAME.top`.
      const view = camera.matrixWorldInverse.elements
      const proj = camera.projectionMatrix.elements
      const ceil = frameCeiling(view, proj, x, z, YETI_FRAME.top)
      const cut = frameCeiling(view, proj, x, z, YETI_FRAME.cutTop)
      const ease = 1 - Math.exp(-dt / YETI_FRAME.easeS)
      const snap = !sim.placed || !Number.isFinite(sim.crownCeil) || !Number.isFinite(ceil)
      sim.crownCeil = snap ? ceil : sim.crownCeil + (ceil - sim.crownCeil) * ease
      sim.cutCeil = snap || !Number.isFinite(sim.cutCeil) || !Number.isFinite(cut) ? cut : sim.cutCeil + (cut - sim.cutCeil) * ease
      if (fighting && boarding && !sim.landed) scale = Math.min(scale, (sim.crownCeil - y) / YETI_FRAME.crown)
      else if (fighting && !boarding) {
        // Smaller, it stands higher in the drifts (never over the snow), its resting fists where they stood at full size: its
        // ridge was picked and is held on them (`inFrame`), and stood lower, a valley wall hid all but its head. A lope's hop counts.
        // Where even `minScale` would cut its crown off (level 4's turn at 41 s, where only near ridges are in sight, #2179), it
        // shrinks on to `cutScale` to keep it under `cutTop`.
        let raise = ridgeFit(_fit, sim.crownCeil - lift, y, ground, YETI_FRAME.minScale)
        if (y + raise + _fit.scale * YETI_FRAME.crown > sim.cutCeil - lift) raise = ridgeFit(_fit, sim.cutCeil - lift, y, ground, YETI_FRAME.cutScale)
        scale = _fit.scale
        y += raise
        sim.standScale = scale
      }
      if (!boarding) y += Math.min(0, riseOffset(age)) + lift + toppleSink(sinceDefeat)
      if (!(boarding && !fighting)) scaleHits(scale * hitK)
      root.scale.setScalar(scale)
      root.rotation.order = 'YXZ'
      root.rotation.y = sim.yaw
      root.rotation.x = boarding ? lean : toppleAngle(sinceDefeat)
      root.rotation.z = sim.toppling ? sim.topple.roll : 0
      root.position.set(x, y, z)
      sim.x = x
      sim.y = y
      sim.z = z
      placeTrain(cars, track, rideS, seat, jolt, age)
      if (isE2E) {
        e2eBoss.aboard = sim.landed && fighting ? Math.round(seatOf(sim.board, age)) : null
        e2eBoss.crown = fighting ? _ndc.set(x, y + scale * YETI_FRAME.crown, z).project(camera).y : null
      }
      if (!sim.placed) {
        sim.placed = true
        snowBurst(x, centre, z, RISE_TRAUMA)
      }

      if (fighting && sim.throwArm < 0 && !roaring && sim.lopeStart < 0 && age >= Math.max(sim.nextThrow, YETI_RISE.riseS)
        && sim.throws < YETI_SNOWBALL.max) {
        const opening = opensWithThrow(lastPhase, sim.throws, roarT)
        const arm = opening || timeToWindow(roarW, roarT) > THROW_S
          ? throwArmAlive(sim.nextArm, leftAlive, rightAlive)
          : -1
        if (arm >= 0) {
          sim.throwArm = arm
          sim.throwStart = age
          sim.thrown = false
          sim.opening = opening
          sim.nextArm = 1 - arm
        }
      }
      if (sim.throwArm >= 0) {
        const u = age - sim.throwStart
        const fist = parts.get(FISTS[sim.throwArm])
        if (!fighting || weakPointHp(state, FISTS[sim.throwArm]) <= 0) sim.throwArm = -1
        else if (!sim.thrown && u >= YETI_THROW.windupS && fist) {
          sim.thrown = true
          sim.throws += 1
          if (balls.launch(fist, sim.nextSide)) sim.nextSide = -sim.nextSide as 1 | -1
        }
        if (sim.throwArm >= 0 && u >= THROW_S) {
          sim.throwArm = -1
          sim.nextThrow = age + YETI_THROW.gapS
        }
      }

      const roar = fighting ? windowAmount(roarW, roarT) : 0
      head.rotation.x = -B.roarTilt * roar + Math.sin(age * 1.3) * 0.04
      mouth.scale.y = 0.3 + 1.5 * roar
      sim.guard = leftAlive !== rightAlive ? Math.min(1, sim.guard + dt * 3) : 0
      let n = 0
      for (let s = 0; s < 2; s++) {
        const side = FIST_SIDE[s]
        // Hand over hand along the car tops while it climbs.
        const swing = sim.throwArm === s ? throwSwing(age - sim.throwStart) : climb * Math.sin(age * 9 + s * Math.PI)
        fistPose(sim.fist, side, roar, swing, age, (s === 0 ? leftAlive : rightAlive) ? sim.guard : 0)
        elbowPose(sim.elbow, side, sim.fist)
        setLimb(limbs, n++, side * B.shoulder[0], B.shoulder[1], B.shoulder[2], sim.elbow.x, sim.elbow.y, sim.elbow.z, B.upperArmRadius)
        setLimb(limbs, n++, sim.elbow.x, sim.elbow.y, sim.elbow.z, sim.fist.x, sim.fist.y, sim.fist.z, B.forearmRadius)
        const fist = parts.get(FISTS[s])
        if (fist) {
          fist.position.set(sim.fist.x, sim.fist.y, sim.fist.z)
          fist.rotation.set(-1.2 * roar - 0.6 * Math.max(0, -swing), 0, 0)
        }
      }
      limbs.instanceMatrix.needsUpdate = true
      // Its bounds change every frame; recomputed only when something asks (the e2e box).
      limbs.boundingBox = null
      if (isExposed(state, 'chest')) YETI_CHEST_EXPOSED_MAT.emissiveIntensity = 2 + 0.8 * Math.sin(age * 7)

      balls.step(dt, camera)

      if (sim.toppling && !sim.fell && sim.topple.drop >= 0.5) {
        sim.fell = true
        snowBurst(x, groundFn(x, z), z, FALL_TRAUMA)
      } else if (!fighting && !sim.fell && sinceDefeat >= YETI_RISE.toppleS) {
        sim.fell = true
        const back = 650 // its head and shoulders land behind it
        snowBurst(x - sy * back, groundFn(x - sy * back, z - cy * back), z - cy * back, FALL_TRAUMA)
        snowBurst(x, ground, z, FALL_TRAUMA)
      }
    },
    [aim, camera, groundFn, sim, balls, track],
  )

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    if (w.id === 'chest') return <mesh geometry={YETI_CHEST_GEO} material={exposed ? YETI_CHEST_EXPOSED_MAT : YETI_CHEST_MAT} />
    return <mesh geometry={YETI_FIST_GEO} material={YETI_FUR_MAT} scale={w.id === 'fist-r' ? [-1, 1, 1] : [1, 1, 1]} />
  }, [])

  const body = (
    <>
      <mesh geometry={YETI_BODY_GEO} material={YETI_FUR_MAT} />
      <group ref={headRef} position={[...B.head]}>
        <mesh geometry={YETI_HEAD_GEO} material={YETI_FUR_MAT} />
        <mesh ref={mouthRef} geometry={YETI_MOUTH_GEO} material={YETI_FUR_MAT} position={YETI_MOUTH_OFFSET} />
      </group>
      <instancedMesh ref={limbsRef} args={[YETI_LIMB_GEO, YETI_FUR_MAT, 4]} frustumCulled={false} />
    </>
  )

  return (
    <BossBase
      {...props}
      spec={YETI}
      move={move}
      tell={tell}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={EXIT_SECONDS}
      deathStyle={YETI_PART_DEATH_STYLE}
    >
      <instancedMesh ref={balls.ref} args={[SNOWBALL_GEO, SNOWBALL_MAT, YETI_THROW.pool]} visible={active} frustumCulled={false} count={0} />
      <instancedMesh ref={carsRef} args={[TRAIN_CAR_GEO, TRAIN_CAR_MAT, YETI_BOARD.cars]} visible={active} frustumCulled={false} />
    </BossBase>
  )
}
