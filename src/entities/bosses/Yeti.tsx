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

  useEffect(() => () => {
    eventBus.emit(AURORA_INTENSITY_EVENT, AURORA_DEFAULT_INTENSITY)
    if (isE2E) e2eBoss.aboard = null
  }, [])

  const { move, tell } = useMemo(() => {
    const look = { heading: new THREE.Vector3(), headed: false }
    const perch: Perch = { x: 0, z: 0, slot: 0, sign: 1 }
    /** Where it lays its slots: the rider's look turned on into the turn it is in (`leadLook`). */
    const turnLead: { x: number; z: number; sign: 1 | -1 } = { x: 0, z: -1, sign: 1 }
    let placed = false
    let anchorX = 0
    let anchorZ = 0
    let holdStart = 0
    /** Last game age its chest was in the rider's look and sight (or it was on its way to a new ridge). */
    let seenAt = 0
    /** Its weak points' hp last frame: a hit since means the rider has it in sight, whatever its head height says. */
    let lastHp = 0
    /** When its chest last took a hit, for `heldRoarT`. */
    let lastChestHp = 0
    let chestHitAt = -Infinity
    /** How far up the frame `input.seen` lets its raised fists stand (one of `YETI_ROAM.pickTops`): the last ridge's, once picked. */
    let pickTop: number = 1
    /** How much nearer the rider may come before its head must still stand under `holdTop` (`YETI_ROAM.closeIn` while picking). */
    let closeIn: number = 0
    /** Whether `input.seen` also wants its resting fists clear of the snow from where the rider will be (`YETI_ROAM.sightAhead`). */
    let fromLater = false
    /** Its live fists (a `restingFistsInSight` mask), and whether `input.seen` wants all of them clear of the snow or any one (#2192). */
    let liveFists = 3
    let allFists = true
    let lopeStart = -1
    let fromX = 0
    let fromZ = 0
    const lope: Lope = { t: 0, lift: 0 }
    let yaw = 0
    let roarEpoch = 0
    let wasRoaring = false
    let wasLastPhase = false
    let throwArm = -1
    /** The highest its feet stand this fight: `YETI_STAND.underEye` under the rider's eye as it rises (#2005). */
    let feetCap = Infinity
    /** Its last fist drawn in before its chest (`fistPose`'s `guard`), eased in once the other is beaten. */
    let guard = 0
    let throwStart = 0
    let thrown = false
    /** The throw in hand is its opening one, which holds the first roar back (`openingRoarT`). */
    let openingThrow = false
    let nextThrow = 0
    let nextArm = 0
    let nextSide: 1 | -1 = 1
    let throws = 0
    let tellT = 0
    let nextPuff = 0
    let fell = false
    const fistAt: Point3 = { x: 0, y: 0, z: 0 }
    const elbowAt: Point3 = { x: 0, y: 0, z: 0 }
    /** Where it stood last frame. */
    let lastX = 0
    let lastY = 0
    let lastZ = 0
    /** The Yeti Boards (#1385): when its bound off the ridge began (-1 before; from `fromX/Y/Z`), and once it has landed on the train. */
    let boardAt = -1
    let fromY = 0
    let landed = false
    let landedAt = -1
    const board = createBoard()
    const bound: Bound = { t: 0, lift: 0, scale: 1 }
    /** Its roar windows aboard, counted as they open. */
    let roarWindow = -1
    /** Beaten aboard: where it went over the side from, and the side (the track's right at that car). */
    let toppling = false
    const topple: Topple = { roll: 0, out: 0, drop: 0 }
    let fellSeat = 0
    let burst = false
    /** The eased highest its crown may stand in the world, and the scale on its ridge that keeps it there (`YETI_FRAME`). */
    let crownCeil = Infinity
    /** The same at `YETI_FRAME.cutTop`, the most its crown may stand before it is cut off. */
    let cutCeil = Infinity
    let standScale: number = YETI_STAND.scale

    const input: PerchInput = {
      index: buildTrackIndex(track),
      avoid: [],
      camera: { x: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
      seen: (x, z) => inFrame(camera, groundFn, x, z, feetCap, pickTop, YETI_ROAM.pickSide, closeIn, fromLater ? _later : null, YETI_FRAME.minScale, liveFists, allFists),
    }

    /**
     * `repick` moves `perch` to a clear ridge ahead; `lead` lays its slots ahead of the turn the rider is in (`leadLook`,
     * from the eased heading before this frame's aim), for the rise: level 4's Yeti rises as the helix lets out, and a ridge
     * picked on the look as it was then left the frame as the car came round, so it was lost and loped its first two
     * seconds (#937). Not for a lope: once the helix is behind, the eased heading's lag points at the turn just made.
     */
    const aim = (dt: number, repick: boolean, lead = false) => {
      const lagX = look.heading.x
      const lagZ = look.heading.z
      aimAtRider(camera, _cam, look, input, dt)
      if (!repick) return
      const lookX = input.forwardX
      const lookZ = input.forwardZ
      if (lead) {
        leadLook(turnLead, lagX, lagZ, lookX, lookZ, perch.sign)
        perch.sign = turnLead.sign
        input.forwardX = turnLead.x
        input.forwardZ = turnLead.z
      }
      const rideS = distanceAtT(track, rideProgress())
      pointAtLoopDistance(track, rideS, _now)
      pointAtLoopDistance(track, rideS + YETI_ROAM.sightAhead, _later)
      _later.y += _cam.y - _now.y
      let seen = false
      for (let c = 0; c < 6 && !seen; c++) {
        closeIn = c % 2 === 0 ? YETI_ROAM.closeIn : 0
        allFists = c < 2
        fromLater = c < 4
        for (let i = 0; i < YETI_ROAM.pickTops.length && !seen; i++) {
          pickTop = YETI_ROAM.pickTops[i]
          seen = pickSeenPerch(perch, input, YETI_PERCH)
        }
      }
      closeIn = 0
      fromLater = false
      if (!seen && !pickPerch(perch, input, YETI_PERCH)) firstSlot(perch, input, YETI_PERCH)
      input.forwardX = lookX
      input.forwardZ = lookZ
    }

    // The tell: snow puffs off the ridge it will climb (the aurora's flare is `YETI.tell.event`).
    const tell = (dt: number) => {
      tellT += dt
      aim(dt, true)
      if (tellT >= nextPuff) {
        nextPuff += PUFF_EVERY_S
        getExplosionPool()?.explode(_p.set(perch.x, groundFn(perch.x, perch.z) + 40, perch.z), SNOW_BURST_DEATH_STYLE)
      }
    }

    const move = ({ root, parts, state, dt, age, sinceDefeat, retract, scaleHits }: BossFrame) => {
      const limbs = limbsRef.current
      const cars = carsRef.current
      const head = headRef.current
      const mouth = mouthRef.current
      if (!limbs || !head || !mouth || !cars) return
      const fighting = sinceDefeat < 0
      if (!fighting && !burst) {
        // Its own defeat burst (not BossBase's `defeatBurst`), so it can shrink with it aboard; shared JS has no room (#2122).
        burst = true
        const k = landed ? YETI_BOARD.scale : 1
        root.getWorldPosition(_p)
        for (const o of BOSS_DEFEAT_BURST_OFFSETS) getExplosionPool()?.explode(_burstAt.copy(o).multiplyScalar(k).add(_p), landed ? ABOARD_BURST : BOSS_DEFEAT_DEATH_STYLE)
      }
      aim(dt, false)

      const lastPhase = currentPhase(state) === 1
      // Its fists broken, it bounds off its ridge for the front car (#1385), and roars with its chest open once it has reeled (`YETI_REEL_S`).
      if (lastPhase && !wasLastPhase) {
        wasLastPhase = true
        throwArm = -1
        lopeStart = -1
        boardAt = age
        fromX = lastX
        fromY = lastY
        fromZ = lastZ
        roarEpoch = age - YETI_LAST_ROAR.first + YETI_REEL_S
        eventBus.emit(CAMERA_TRAUMA_EVENT, RISE_TRAUMA[0], RISE_TRAUMA[1])
      }
      const boarding = boardAt >= 0
      if (boarding && !landed && age - boardAt >= YETI_BOARD.boundS) {
        landed = true
        landedAt = age
        boardLand(board, age)
        eventBus.emit(CAMERA_TRAUMA_EVENT, BOARD_TRAUMA[0], BOARD_TRAUMA[1])
      }
      if (landed && fighting) boardClimb(board, age)
      const chestHp = weakPointHp(state, 'chest')
      if (chestHp < lastChestHp) {
        chestHitAt = age
        if (landed && fighting && boardHit(board, roarWindow, age)) eventBus.emit(CAMERA_TRAUMA_EVENT, KNOCK_TRAUMA[0], KNOCK_TRAUMA[1])
      }
      lastChestHp = chestHp
      const roarT = openingRoarT(heldRoarT(lastPhase, age - roarEpoch, age - chestHitAt), openingThrow && throwArm >= 0)
      roarEpoch = age - roarT
      const roarW = lastPhase ? YETI_LAST_ROAR : YETI_ROAR
      const roaring = fighting && inWindow(roarW, roarT)
      if (roaring !== wasRoaring) {
        wasRoaring = roaring
        eventBus.emit(AURORA_INTENSITY_EVENT, roaring ? AURORA_ROAR : AURORA_DEFAULT_INTENSITY)
        // Aboard, each roar window knocks it back once (`boardHit`).
        if (boarding && roaring) roarWindow += 1
      }
      // Aboard, its last stand, the chest stays open to the fall (#2172): shut a second between roars, the review's frame at 52 s had nothing to shoot.
      retract('chest', !landed && chestRetracted(lastPhase, roarT))

      const leftAlive = weakPointHp(state, FISTS[0]) > 0
      const rightAlive = weakPointHp(state, FISTS[1]) > 0
      // Both fists stand in for its body once neither is left.
      liveFists = leftAlive === rightAlive ? 3 : leftAlive ? 1 : 2
      const hp = weakPointHp(state, FISTS[0]) + weakPointHp(state, FISTS[1]) + weakPointHp(state, 'chest')
      if (!placed) feetCap = camera.getWorldPosition(_cam).y - YETI_STAND.underEye
      if (!placed) {
        look.headed = false
        aim(0, true, true)
        anchorX = perch.x
        anchorZ = perch.z
        holdStart = age
        seenAt = age
      } else if (lopeStart >= 0 || hp < lastHp || inFrame(camera, groundFn, anchorX, anchorZ, feetCap, Math.max(YETI_ROAM.holdTop, pickTop), YETI_ROAM.holdSide, 0, null, standScale, liveFists)) {
        seenAt = age
      }
      lastHp = hp
      const lost = age - seenAt >= YETI_ROAM.unseenS
      // The rider closing in will soon have its head over the top of the frame: on before it does, roar or not.
      // So will its crown, once it has shrunk to `leaveScale` to keep it in (#2179).
      const crowded = placed && fighting && lopeStart < 0 && throwArm < 0 && (standScale < YETI_FRAME.leaveScale
        || (age - holdStart >= YETI_ROAM.unseenS && !inFrame(camera, groundFn, anchorX, anchorZ, feetCap, YETI_ROAM.holdTop, YETI_ROAM.holdSide, YETI_ROAM.closeIn, null, standScale, liveFists)))
      // A roar the rider can't see is no use: lost, it lopes on even through one.
      if (!boarding && placed && fighting && lopeStart < 0 && throwArm < 0 && (lost || crowded || (!roaring && timeToWindow(roarW, roarT) > YETI_ROAM.lopeS))) {
        const dx = anchorX - _cam.x
        const dz = anchorZ - _cam.z
        const ahead = dx * look.heading.x + dz * look.heading.z
        const side = dz * look.heading.x - dx * look.heading.z
        if (lost || crowded || needsRelocate(YETI_ROAM, age - holdStart, ahead, side)) {
          // Lost behind a wall or a turn: the eased heading still points the old way, so take the rider's look as it is now.
          if (lost) look.headed = false
          aim(0, true)
          fromX = anchorX
          fromZ = anchorZ
          anchorX = perch.x
          anchorZ = perch.z
          lopeStart = age
        }
      }

      let x = anchorX
      let z = anchorZ
      let lift = 0
      if (lopeStart >= 0) {
        lopeAt(lope, age - lopeStart)
        x = fromX + (anchorX - fromX) * lope.t
        z = fromZ + (anchorZ - fromZ) * lope.t
        lift = lope.lift
        if (age - lopeStart >= YETI_ROAM.lopeS) {
          lopeStart = -1
          holdStart = age
          snowBurst(x, groundFn(x, z), z, LAND_TRAUMA)
        }
      }

      // Aboard, everything is placed by ride distance ahead of the rider's seat, so the moving car frames it.
      const rideS = distanceAtT(track, rideProgress())
      let y = 0
      let scale: number = fighting ? YETI_STAND.scale : standScale
      // Its weak points are hit at this many times its drawn size.
      let hitK = 1
      let lean = 0
      let climb = 0
      let seat = -1
      let jolt = 0
      if (boarding && !fighting) {
        if (!toppling) {
          toppling = true
          fellSeat = landed ? seatOf(board, age) : 0
        }
        // The base stays on the car it fell from as the train rolls on, so the rider sees the roll and the splash.
        const h = placeOnTrain(track, rideS, fellSeat)
        const tp = toppleAside(topple, sinceDefeat)
        x = _at.x + Math.cos(h.yaw) * tp.out
        z = _at.z - Math.sin(h.yaw) * tp.out
        const baseY = _at.y + YETI_BOARD.carTop - YETI_BOARD.dip
        y = baseY + (groundFn(x, z) - 2 - baseY) * tp.drop
        scale = landed ? YETI_BOARD.scale : bound.scale
      } else if (boarding && !landed) {
        const b = boundAt(bound, age - boardAt, standScale)
        placeOnTrain(track, rideS, 0)
        x = fromX + (_at.x - fromX) * b.t
        z = fromZ + (_at.z - fromZ) * b.t
        y = Math.max(fromY + (_at.y + YETI_BOARD.carTop - fromY) * b.t, groundFn(x, z)) + b.lift
        scale = b.scale
        // Its chest is hit at its true size on the ridge, growing to `hitScale` times it as it lands.
        hitK = 1 + (YETI_BOARD.hitScale - 1) * b.t
      } else if (boarding) {
        seat = seatOf(board, age)
        jolt = landJolt(age - landedAt)
        placeOnTrain(track, rideS, seat)
        x = _at.x
        z = _at.z
        y = _at.y + YETI_BOARD.carTop - YETI_BOARD.dip - jolt * carLoad(seat, 0)
        scale = YETI_BOARD.scale
        hitK = YETI_BOARD.hitScale
        climb = climbing(board, age)
        lean = 0.5 * climb - 0.45 * stagger(board, age)
      }

      const target = Math.atan2(_cam.x - x, _cam.z - z)
      if (!toppling) yaw = placed ? approachAngle(yaw, target, 1 - Math.exp(-dt / TURN_TAU)) : target
      const cy = Math.cos(yaw)
      const sy = Math.sin(yaw)
      // On the snow under its feet, not on a crest under its middle.
      const centre = groundFn(x, z)
      const ground = Math.max((centre + groundFn(x + 112 * cy, z - 112 * sy) + groundFn(x - 112 * cy, z + 112 * sy)) / 3, centre - 60)
      // Its rise's overshoot counts in the fit, so it doesn't climb over the top as it hauls itself up.
      if (!boarding) y = Math.min(ground - YETI_STAND.wade, feetCap) + Math.max(0, riseOffset(age))
      // Whole in the frame (#2172): on a ridge, a lope or the bound, it stands smaller rather than put its crown over `YETI_FRAME.top`.
      const view = camera.matrixWorldInverse.elements
      const proj = camera.projectionMatrix.elements
      const ceil = frameCeiling(view, proj, x, z, YETI_FRAME.top)
      const cut = frameCeiling(view, proj, x, z, YETI_FRAME.cutTop)
      const ease = 1 - Math.exp(-dt / YETI_FRAME.easeS)
      const snap = !placed || !Number.isFinite(crownCeil) || !Number.isFinite(ceil)
      crownCeil = snap ? ceil : crownCeil + (ceil - crownCeil) * ease
      cutCeil = snap || !Number.isFinite(cutCeil) || !Number.isFinite(cut) ? cut : cutCeil + (cut - cutCeil) * ease
      if (fighting && boarding && !landed) scale = Math.min(scale, (crownCeil - y) / YETI_FRAME.crown)
      else if (fighting && !boarding) {
        // Smaller, it stands higher in the drifts (never over the snow), its resting fists where they stood at full size: its
        // ridge was picked and is held on them (`inFrame`), and stood lower, a valley wall hid all but its head. A lope's hop counts.
        // Where even `minScale` would cut its crown off (level 4's turn at 41 s, where only near ridges are in sight, #2179), it
        // shrinks on to `cutScale` to keep it under `cutTop`.
        let raise = ridgeFit(_fit, crownCeil - lift, y, ground, YETI_FRAME.minScale)
        if (y + raise + _fit.scale * YETI_FRAME.crown > cutCeil - lift) raise = ridgeFit(_fit, cutCeil - lift, y, ground, YETI_FRAME.cutScale)
        scale = _fit.scale
        y += raise
        standScale = scale
      }
      if (!boarding) y += Math.min(0, riseOffset(age)) + lift + toppleSink(sinceDefeat)
      if (!(boarding && !fighting)) scaleHits(scale * hitK)
      root.scale.setScalar(scale)
      root.rotation.order = 'YXZ'
      root.rotation.y = yaw
      root.rotation.x = boarding ? lean : toppleAngle(sinceDefeat)
      root.rotation.z = toppling ? topple.roll : 0
      root.position.set(x, y, z)
      lastX = x
      lastY = y
      lastZ = z
      placeTrain(cars, track, rideS, seat, jolt, age)
      if (isE2E) {
        e2eBoss.aboard = landed && fighting ? Math.round(seatOf(board, age)) : null
        e2eBoss.crown = fighting ? _ndc.set(x, y + scale * YETI_FRAME.crown, z).project(camera).y : null
      }
      if (!placed) {
        placed = true
        snowBurst(x, centre, z, RISE_TRAUMA)
      }

      if (fighting && throwArm < 0 && !roaring && lopeStart < 0 && age >= Math.max(nextThrow, YETI_RISE.riseS)
        && throws < YETI_SNOWBALL.max) {
        const opening = opensWithThrow(lastPhase, throws, roarT)
        const arm = opening || timeToWindow(roarW, roarT) > THROW_S
          ? throwArmAlive(nextArm, leftAlive, rightAlive)
          : -1
        if (arm >= 0) {
          throwArm = arm
          throwStart = age
          thrown = false
          openingThrow = opening
          nextArm = 1 - arm
        }
      }
      if (throwArm >= 0) {
        const u = age - throwStart
        const fist = parts.get(FISTS[throwArm])
        if (!fighting || weakPointHp(state, FISTS[throwArm]) <= 0) throwArm = -1
        else if (!thrown && u >= YETI_THROW.windupS && fist) {
          thrown = true
          throws += 1
          if (balls.launch(fist, nextSide)) nextSide = -nextSide as 1 | -1
        }
        if (throwArm >= 0 && u >= THROW_S) {
          throwArm = -1
          nextThrow = age + YETI_THROW.gapS
        }
      }

      const roar = fighting ? windowAmount(roarW, roarT) : 0
      head.rotation.x = -B.roarTilt * roar + Math.sin(age * 1.3) * 0.04
      mouth.scale.y = 0.3 + 1.5 * roar
      guard = leftAlive !== rightAlive ? Math.min(1, guard + dt * 3) : 0
      let n = 0
      for (let s = 0; s < 2; s++) {
        const side = FIST_SIDE[s]
        // Hand over hand along the car tops while it climbs.
        const swing = throwArm === s ? throwSwing(age - throwStart) : climb * Math.sin(age * 9 + s * Math.PI)
        fistPose(fistAt, side, roar, swing, age, (s === 0 ? leftAlive : rightAlive) ? guard : 0)
        elbowPose(elbowAt, side, fistAt)
        setLimb(limbs, n++, side * B.shoulder[0], B.shoulder[1], B.shoulder[2], elbowAt.x, elbowAt.y, elbowAt.z, B.upperArmRadius)
        setLimb(limbs, n++, elbowAt.x, elbowAt.y, elbowAt.z, fistAt.x, fistAt.y, fistAt.z, B.forearmRadius)
        const fist = parts.get(FISTS[s])
        if (fist) {
          fist.position.set(fistAt.x, fistAt.y, fistAt.z)
          fist.rotation.set(-1.2 * roar - 0.6 * Math.max(0, -swing), 0, 0)
        }
      }
      limbs.instanceMatrix.needsUpdate = true
      // Its bounds change every frame; recomputed only when something asks (the e2e box).
      limbs.boundingBox = null
      if (isExposed(state, 'chest')) YETI_CHEST_EXPOSED_MAT.emissiveIntensity = 2 + 0.8 * Math.sin(age * 7)

      balls.step(dt, camera)

      if (toppling && !fell && topple.drop >= 0.5) {
        fell = true
        snowBurst(x, groundFn(x, z), z, FALL_TRAUMA)
      } else if (!fighting && !fell && sinceDefeat >= YETI_RISE.toppleS) {
        fell = true
        const back = 650 // its head and shoulders land behind it
        snowBurst(x - sy * back, groundFn(x - sy * back, z - cy * back), z - cy * back, FALL_TRAUMA)
        snowBurst(x, ground, z, FALL_TRAUMA)
      }
    }

    return { move, tell }
  }, [track, groundFn, camera, balls])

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
