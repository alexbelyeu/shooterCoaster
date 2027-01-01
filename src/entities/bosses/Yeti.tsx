import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { groundBurst, shake } from './groundBurst'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_DEFEAT_BURST_OFFSETS, fallOf, scaleDeathStyle } from '@/effects/deathStyles'
import { encore } from '@/levels/environments/biomes/arctic/encore'
import { SNOWBALL_DEATH_STYLE, SNOW_BURST_DEATH_STYLE, YETI_PART_DEATH_STYLE } from '@/effects/worldDeathStyles/arctic'
import type { HeightFunction } from '@/utils/terrainNoise'
import { AURORA_DEFAULT_INTENSITY, AURORA_INTENSITY_EVENT } from '@/levels/environments/biomes/arctic/aurora'
import { calve } from '@/levels/environments/biomes/arctic/shelfBreak.hot'
import { levelTime } from '@/store/useGameStore'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { setLimb } from './bossLimbs'
import { currentPhase, isExposed, weakPointHp, type WeakPointSpec } from './bossModel'
import { YETI, YETI_SNOWBALL } from './bossSpecs'
import {
  SLAB_GEO, SLAB_MAT, SNOWBALL_GEO, SNOWBALL_MAT, SNOW_LUMP_GEO, SNOW_LUMP_MAT, TRAIN_CAR_GEO, TRAIN_CAR_MAT, YETI_BODY_GEO, YETI_CHEST_EXPOSED_MAT, YETI_CHEST_GEO, YETI_CHEST_MAT, YETI_FIST_GEO,
  YETI_FUR_MAT, YETI_HEAD_GEO, YETI_LIMB_GEO, YETI_MOUTH_GEO, YETI_MOUTH_OFFSET,
} from './yetiAssets'
import { approachAngle, inWindow, timeToWindow, windowAmount, windowCycle } from './bossCycle.hot'
import {
  SLAB_STAND, YETI_BOARD_BY_S, YETI_FRAME, YETI_LEAP, YETI_RISE, YETI_SLAB, YETI_STAND, YETI_STANDS, YETI_LAST_ROAR, YETI_REEL_S, YETI_ROAR, YETI_NIGHT, YETI_THROW, YETI_WARNING, YETI_FLURRY, YETI_GUST, THROW_S,
  chestHarm, chestRetracted, elbowPose, fistPose, flurryBall, flurryT, flurryThrowT, leapAt, frameCeiling, openingRoarT, ridgeFit, opensWithThrow, packedFist, riseOffset, slabPose, throwArmAlive, throwSwing, type Leap,
} from './yetiMotion.hot'
import type { Point3 } from '@/utils/vec3'
import { THROWING } from '@/entities/enemies/bruteThrow.hot'
import { SLAB_UP, snowballLetBy } from './yetiSnowball'
import { useBossProjectiles, type BossProjectileKind } from './bossProjectiles'
import { YETI_BODY } from './bossBodies'
import {
  YETI_BOARD, boardClimb, boardHit, boardLand, boundAt, cargoLost, carAhead, carLoad, climbing, createBoard, landJolt, pointAtLoopDistance, seatOf, stagger,
  YETI_FALL, fallAt, landOut, lumpAt, type Bound, type Fall, type Lump,
} from './yetiBoard.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { distanceAtT } from '@/track/arcLength.hot'
import { e2eBoss, isE2E } from '@/testing/e2eState'

const FISTS = ['fist-l', 'fist-r'] as const
const FIST_SIDE = [1, -1] as const
const PACKED_AT = [0, 0, 20] as const
const PACKED_SCALE = 2.4
const TURN_TAU = 0.5
const AURORA_ROAR = 2.6
const PUFF_EVERY_S = 0.5
const RISE_TRAUMA = [0.3, 450] as const
const LAND_TRAUMA = [0.12, 250] as const
const SPLAT_TRAUMA = [0.25, 300] as const
const FALL_TRAUMA = [0.7, 900] as const
/** The snow off its fall: at the ridge's size its chunks crossed the camera as slabs (#2293). */
const FALL_SNOW = scaleDeathStyle(SNOW_BURST_DEATH_STYLE, 0.45)
const EXIT_SECONDS = YETI_FALL.sinkAt + YETI_FALL.sinkS
/** Half its height at scale 1. */
const HALF_HEIGHT = 450

const _cam = new THREE.Vector3()
const _p = new THREE.Vector3()
const _burstAt = new THREE.Vector3()
const _ndc = new THREE.Vector3()
const _car = new THREE.Object3D()
/** The train's one morph influence (`cargoLost`), its `InstancedMesh`'s own array: three gives an instanced mesh none. */
const _shed = [0]
const _at: Point3 = { x: 0, y: 0, z: 0 }
const _ahead: Point3 = { x: 0, y: 0, z: 0 }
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

const _lump: Lump = { along: 0, out: 0, radius: 0, roll: 0 }

/** The avalanche `u` seconds after the Yeti lands at (`x`, `z`) beside rails heading `yaw`. */
function placeLumps(lumps: THREE.InstancedMesh, groundFn: HeightFunction, x: number, z: number, yaw: number, u: number, sink: number): void {
  for (let i = 0; i < YETI_FALL.lumps; i++) {
    const l = lumpAt(_lump, i, u)
    const p = _car.position.set(l.out, 0, l.along).applyEuler(_car.rotation.set(0, yaw, 0))
    p.x += x
    p.z += z
    p.y = groundFn(p.x, p.z) - 40 * sink
    _car.rotation.z = l.roll
    _car.scale.set(l.radius * 1.5, l.radius, l.radius)
    _car.updateMatrix()
    lumps.setMatrixAt(i, _car.matrix)
  }
  _car.scale.setScalar(1)
  lumps.count = YETI_FALL.lumps
  lumps.instanceMatrix.needsUpdate = true
}

const _fit = { scale: 1 }

function snowBurst(x: number, y: number, z: number, trauma: readonly [number, number]) {
  groundBurst(SNOW_BURST_DEATH_STYLE, x, y, z, trauma)
}

const SNOWBALLS: BossProjectileKind = {
  flight: YETI_THROW,
  score: YETI_SNOWBALL.score,
  label: 'Dodged!',
  radius: 65,
  deathStyle: SNOWBALL_DEATH_STYLE,
  spin: { x: 4, xPerSlot: 1, y: 3, yPerSlot: 0.5 },
  passTrauma: SPLAT_TRAUMA,
  onPass: snowballLetBy,
}

const SLAB: BossProjectileKind = { ...SNOWBALLS, flight: YETI_SLAB, label: 'Cracked!', radius: 130 }

/** Whistles past without a splat: with the chest to shoot too, a slow player lets some by, and they would cost its chain (#3071). */
const FLURRY: BossProjectileKind = {
  ...SNOWBALLS,
  flight: YETI_FLURRY,
  deathStyle: scaleDeathStyle(SNOWBALL_DEATH_STYLE, 0.05),
  passTrauma: KNOCK_TRAUMA,
  onPass: undefined,
}

/** Antarctica finale: shoot its fists to stop the throws, then its chest while it roars; a snowball shot down is a bonus kill, one let by splats and, from the second on, breaks the combo unless his slab is up. */
export default function Yeti(props: BossProps) {
  const { id, track, groundFn, active } = props
  const camera = useThree((s) => s.camera)
  const limbsRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.Group>(null)
  const mouthRef = useRef<THREE.Mesh>(null)
  const carsRef = useRef<THREE.InstancedMesh>(null)
  const lumpsRef = useRef<THREE.InstancedMesh>(null)
  const balls = useBossProjectiles(id, SNOWBALLS)
  const slab = useBossProjectiles(`${id}-slab`, SLAB)
  const flurry = useBossProjectiles(`${id}-flurry`, FLURRY)

  useEffect(() => () => {
    eventBus.emit(AURORA_INTENSITY_EVENT, AURORA_DEFAULT_INTENSITY)
    THROWING.held = false
    SLAB_UP.value = false
    if (isE2E) e2eBoss.aboard = null
  }, [])

  const { move, tell } = useMemo(() => {
    /** Its stand (`YETI_STANDS`), and where on the snow it is. */
    let stand = 0
    let placed = false
    let anchorX = 0
    let anchorZ = 0
    let lastChestHp = 0
    /** Seconds into its flurry (-1 outside one), and the throws of it that have left its hand. */
    let flurrying = -1
    let flurried = 0
    let leapStart = -1
    let fromX = 0
    let fromZ = 0
    const leap: Leap = { t: 0, lift: 0 }
    /** When it tore the slab up (-1 not in hand), the scale it holds it at, and how many chunks are left. */
    let slabAt = -1
    const slabFlight = { ...YETI_SLAB, scale: 1 }
    let chunks = 0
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
    const fistAt: Point3 = { x: 0, y: 0, z: 0 }
    const elbowAt: Point3 = { x: 0, y: 0, z: 0 }
    /** Where it stood last frame. */
    let lastX = 0
    let lastY = 0
    let lastZ = 0
    let lastScale = 1
    /** The Yeti Boards (#1385): when its bound off the ridge began (-1 before; from `fromX/Y/Z`), and once it has landed on the train. */
    let boardAt = -1
    let fromY = 0
    let landed = false
    let landedAt = -1
    const board = createBoard()
    const bound: Bound = { t: 0, lift: 0, scale: 1 }
    /** Its roar windows aboard, counted as they open. */
    let roarWindow = -1
    let gusted = false
    /** Beaten: the car and scale it was thrown from (`fromX/Y/Z` off that car, still mid-bound), and where it lands (`YETI_FALL`). */
    const fall: Fall = { t: 0, lift: 0, scale: 1, pitch: 0, roll: 0, sink: 0 }
    let fellSeat = 0
    let fellScale = 1
    let landX = 0
    let landZ = 0
    let landYaw = 0
    let burst = false
    /** The eased highest its crown may stand in the world, and the scale on its ridge that keeps it there (`YETI_FRAME`). */
    let crownCeil = Infinity
    let standScale: number = YETI_STAND.scale

    /** Its anchor for stand `i`, laid off the rails ahead of the seat. */
    const takeStand = (i: number) => {
      stand = i
      const { ahead, across } = YETI_STANDS[i]
      const { yaw: rails } = placeOnTrain(track, distanceAtT(track, rideProgress()) + ahead, YETI_BOARD.cars)
      anchorX = _at.x + Math.cos(rails) * across
      anchorZ = _at.z - Math.sin(rails) * across
    }

    // The tell: snow puffs where it will climb up (the aurora's flare is `YETI.tell.event`).
    const tell = (dt: number) => {
      tellT += dt
      THROWING.held = true
      takeStand(0)
      if (tellT >= nextPuff) {
        nextPuff += PUFF_EVERY_S
        getExplosionPool()?.explode(_p.set(anchorX, groundFn(anchorX, anchorZ) + 40, anchorZ), SNOW_BURST_DEATH_STYLE)
      }
    }

    const move = (frame: BossFrame) => {
      const { root, parts, state, dt, age, sinceDefeat, retract, forfeit, scaleHits, night } = frame
      const limbs = limbsRef.current
      const cars = carsRef.current
      const lumps = lumpsRef.current
      const head = headRef.current
      const mouth = mouthRef.current
      if (!limbs || !head || !mouth || !cars || !lumps) return
      const fighting = sinceDefeat < 0
      const beaten = !fighting && !burst
      if (beaten) {
        // Its own defeat burst (not BossBase's `defeatBurst`), so it can shrink with it aboard: full size the bursts flew past the rider as slabs (#2122).
        burst = true
        nextPuff = 0
        const k = landed ? YETI_BOARD.scale : 1
        root.getWorldPosition(_p)
        const fall = fallOf(encore.burst, k)
        for (const o of BOSS_DEFEAT_BURST_OFFSETS) getExplosionPool()?.explode(_burstAt.copy(o).multiplyScalar(k).add(_p), fall)
      }
      camera.getWorldPosition(_cam)
      if (fighting && age >= YETI_BOARD_BY_S) for (const f of FISTS) forfeit(f)

      const lastPhase = currentPhase(state) === 1
      // Its fists broken, it bounds off its ridge for the front car (#1385), and roars with its chest open once it has reeled (`YETI_REEL_S`).
      if (lastPhase && !wasLastPhase) {
        wasLastPhase = true
        throwArm = -1
        leapStart = -1
        boardAt = age
        calve(0, levelTime(), true)
        fromX = lastX
        fromY = lastY
        fromZ = lastZ
        roarEpoch = age - YETI_LAST_ROAR.first + YETI_REEL_S
        shake(RISE_TRAUMA)
      }
      const boarding = boardAt >= 0
      frame.harm = chestHarm(boardAt)
      if (boarding && !landed && age - boardAt >= YETI_BOARD.boundS) {
        landed = true
        landedAt = age
        boardLand(board, age)
        shake(BOARD_TRAUMA)
      }
      if (landed && fighting && flurrying < 0) boardClimb(board, age)
      const chestHp = weakPointHp(state, 'chest')
      const chestHit = chestHp < lastChestHp
      lastChestHp = chestHp
      const roarT = openingRoarT(age - roarEpoch, openingThrow && throwArm >= 0)
      roarEpoch = age - roarT
      const roarW = lastPhase ? YETI_LAST_ROAR : YETI_ROAR
      const roaring = fighting && inWindow(roarW, roarT)
      if (roaring !== wasRoaring) {
        wasRoaring = roaring
        eventBus.emit(AURORA_INTENSITY_EVENT, roaring ? AURORA_ROAR : AURORA_DEFAULT_INTENSITY)
        // Aboard, each roar window knocks it back once (`boardHit`).
        if (boarding && roaring) roarWindow += 1
      }
      if (!gusted && roaring && roarWindow === 1 && windowCycle(roarW, roarT) >= YETI_GUST.afterS) {
        gusted = true
        eventBus.emit('weather:start', 'blizzard', YETI_GUST)
      }
      if (chestHit && landed && fighting && windowCycle(roarW, roarT) >= YETI_BOARD.gripS && boardHit(board, roarWindow, age)) shake(KNOCK_TRAUMA)
      flurrying = landed && fighting ? flurryT(roarT) : -1
      if (flurrying < 0) flurried = 0
      // Aboard, its last stand, the chest stays open to the fall (#2172): shut a second between roars, the review's frame at 52 s had nothing to shoot.
      retract('chest', !landed && chestRetracted(lastPhase, roarT))

      const leftAlive = weakPointHp(state, FISTS[0]) > 0
      const rightAlive = weakPointHp(state, FISTS[1]) > 0
      if (!placed) {
        // By night his right throws first: with his left first, the ride review had the open left out of sight for 0.8 s of the next throw.
        if (night) nextArm = 1
        feetCap = _cam.y - YETI_STAND.underEye
        takeStand(0)
      }
      const next = stand + 1
      if (fighting && !boarding && leapStart < 0 && next < YETI_STANDS.length && (age >= YETI_STANDS[next].at || (slabAt >= 0 && chunks <= YETI_SLAB.drops))) {
        slabAt = -1
        fromX = anchorX
        fromZ = anchorZ
        takeStand(next)
        leapStart = age
        snowBurst(fromX, groundFn(fromX, fromZ), fromZ, LAND_TRAUMA)
      }

      let x = anchorX
      let z = anchorZ
      let lift = 0
      if (leapStart >= 0) {
        leapAt(leap, age - leapStart)
        x = fromX + (anchorX - fromX) * leap.t
        z = fromZ + (anchorZ - fromZ) * leap.t
        lift = leap.lift
        if (age - leapStart >= YETI_LEAP.s) {
          leapStart = -1
          snowBurst(x, groundFn(x, z), z, LAND_TRAUMA)
          calve(stand - 1, levelTime())
          if (stand === SLAB_STAND) {
            slabAt = age
            slabFlight.scale = standScale
            for (let i = 0; i < YETI_SLAB.pool; i++) slab.launch(root, i % 2 ? 1 : -1, slabFlight)
          }
        }
      }
      if (slabAt >= 0 && age - slabAt >= YETI_SLAB.holdS) slabAt = -1
      const shielded = slabAt >= 0
      const packed = night && fighting ? packedFist(throwArm, thrown, nextArm, leftAlive, rightAlive) : -1
      for (let i = 0; i < FISTS.length; i++) retract(FISTS[i], age < YETI_RISE.openS || shielded || packed === i)

      // Aboard, everything is placed by ride distance ahead of the rider's seat, so the moving car frames it.
      const rideS = distanceAtT(track, rideProgress())
      let y = 0
      let scale: number = fighting ? YETI_STAND.scale : standScale
      // Its weak points are hit at this many times its drawn size.
      let hitK = 1
      let lean = YETI_LEAP.lean * lift / YETI_LEAP.height
      let climb = 0
      let seat = -1
      let jolt = 0
      if (!fighting) {
        if (beaten) {
          if (landed) fellSeat = seatOf(board, age)
          fellScale = lastScale
          const bendYaw = placeOnTrain(track, rideS + YETI_FALL.bendAhead, YETI_BOARD.cars).yaw
          landYaw = placeOnTrain(track, rideS + YETI_FALL.ahead, YETI_BOARD.cars).yaw
          const out = landOut(landYaw - bendYaw)
          landX = _at.x + Math.cos(landYaw) * out
          landZ = _at.z - Math.sin(landYaw) * out
        }
        placeOnTrain(track, rideS, fellSeat)
        y = _at.y + YETI_BOARD.carTop - YETI_BOARD.dip
        if (beaten) {
          if (landed) fromX = fromY = fromZ = 0
          else {
            fromX = lastX - _at.x
            fromY = lastY - y
            fromZ = lastZ - _at.z
          }
        }
        // Thrown from the car as it rolls on, so it is ahead of the rider all the way.
        fallAt(fall, sinceDefeat, fellScale)
        scale = fall.scale
        x = _at.x + fromX
        x += (landX - x) * fall.t
        z = _at.z + fromZ
        z += (landZ - z) * fall.t
        y += fromY
        y += (groundFn(x, z) - y) * fall.t + fall.lift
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
      if (fighting) yaw = placed ? approachAngle(yaw, target, 1 - Math.exp(-dt / TURN_TAU)) : target
      const cy = Math.cos(yaw)
      const sy = Math.sin(yaw)
      // On the snow under its feet, not on a crest under its middle.
      const centre = groundFn(x, z)
      const ground = Math.max((centre + groundFn(x + 112 * cy, z - 112 * sy) + groundFn(x - 112 * cy, z + 112 * sy)) / 3, centre - 60)
      // Its rise's overshoot counts in the fit, so it doesn't climb over the top as it hauls itself up.
      if (!boarding) y = Math.min(ground - YETI_STAND.wade, feetCap) + Math.max(0, riseOffset(age))
      // Whole in the frame (#2172): at a stand, in a leap or the bound, it stands smaller rather than put its crown over `YETI_FRAME.top`.
      const view = camera.matrixWorldInverse.elements
      const proj = camera.projectionMatrix.elements
      const ceil = frameCeiling(view, proj, x, z, proj[0] > proj[5] ? YETI_FRAME.tallTop : YETI_FRAME.top)
      const ease = 1 - Math.exp(-dt / YETI_FRAME.easeS)
      const snap = !placed || !Number.isFinite(crownCeil) || !Number.isFinite(ceil)
      crownCeil = snap ? ceil : crownCeil + (ceil - crownCeil) * ease
      if (fighting && boarding) scale = Math.min(scale, (crownCeil - y) / YETI_FRAME.crown)
      else if (fighting && !boarding) {
        // Smaller, it stands higher in the drifts (never over the snow), its resting fists where they stood at full size: stood
        // lower, a valley wall hid all but its head. A leap's height counts.
        const raise = ridgeFit(_fit, crownCeil - lift, y, ground)
        scale = _fit.scale
        y += raise
        standScale = scale
      }
      if (!boarding) y += Math.min(0, riseOffset(age)) + lift
      if (fighting) scaleHits(scale * hitK)
      root.scale.setScalar(scale)
      root.rotation.order = 'YXZ'
      root.rotation.y = yaw
      root.rotation.x = fighting ? lean : fall.pitch
      root.rotation.z = fighting ? 0 : fall.roll
      root.position.set(x, y, z)
      if (!fighting) {
        // It tumbles about its middle, not its feet.
        const half = scale * HALF_HEIGHT
        root.position.y += half * (1 + (YETI_FALL.stuck - 1) * fall.t - 3 * fall.sink)
        root.position.sub(_p.set(0, half, 0).applyEuler(root.rotation))
      }
      lastX = x
      lastY = y
      lastZ = z
      lastScale = scale
      placeTrain(cars, track, rideS, seat, jolt, age)
      _shed[0] = landed ? cargoLost(age - landedAt) : 0
      if (isE2E) {
        e2eBoss.aboard = landed && fighting ? Math.round(seatOf(board, age)) : null
        e2eBoss.crown = fighting ? _ndc.set(x, y + scale * YETI_FRAME.crown, z).project(camera).y : null
      }
      if (!placed) {
        placed = true
        snowBurst(x, centre, z, RISE_TRAUMA)
      }

      if (fighting && throwArm < 0 && !roaring && !shielded && age >= Math.max(nextThrow, throws === 0 ? YETI_WARNING.readyS : YETI_RISE.riseS)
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
          if (night && throws === 0) eventBus.emit('wave:announce', YETI_NIGHT.label, 'line')
          nextArm = 1 - arm
        }
      }
      if (throwArm >= 0) {
        const u = age - throwStart
        const T = openingThrow ? YETI_WARNING : YETI_THROW
        const fist = parts.get(FISTS[throwArm])
        if (!fighting || weakPointHp(state, FISTS[throwArm]) <= 0) throwArm = -1
        else if (!thrown && u >= T.windupS && fist) {
          thrown = true
          throws += 1
          if (openingThrow) balls.launch(fist, 0, YETI_WARNING)
          else if (balls.launch(fist, nextSide)) nextSide = -nextSide as 1 | -1
        }
        if (throwArm >= 0 && u >= T.windupS + T.followS) {
          throwArm = -1
          nextThrow = age + YETI_THROW.gapS
        }
      }

      // It rides on with the rider, so what is in the air is thrown from where it is now.
      root.updateMatrixWorld()
      if (flurrying >= 0) {
        const ball = flurryBall(flurrying)
        if (flurried === ball && flurryThrowT(flurrying) >= YETI_FLURRY.windupS && throws < YETI_SNOWBALL.max) {
          const fist = parts.get(FISTS[ball % 2])
          if (fist && flurry.launch(fist, FIST_SIDE[ball % 2])) throws += 1
          flurried += 1
        }
      }
      for (const ball of flurry.slots) {
        if (!ball.live) continue
        if (!fighting) flurry.drop(ball)
        else ball.from.set(ball.side * YETI_BODY.fistForward[0], YETI_BODY.fistForward[1], YETI_BODY.fistForward[2]).applyMatrix4(root.matrixWorld)
      }
      flurry.step(dt, camera)

      const roar = fighting ? windowAmount(roarW, roarT) : 0
      head.rotation.x = -YETI_BODY.roarTilt * roar + Math.sin(age * 1.3) * 0.04
      mouth.scale.y = 0.3 + 1.5 * roar
      guard = leftAlive !== rightAlive ? Math.min(1, guard + dt * 3) : 0
      let n = 0
      for (let s = 0; s < 2; s++) {
        const side = FIST_SIDE[s]
        // Hand over hand along the car tops while it climbs.
        const swing = shielded ? 1 : flurrying >= 0 ? (flurryBall(flurrying) % 2 === s ? throwSwing(flurryThrowT(flurrying), YETI_FLURRY) : 0) : throwArm === s ? throwSwing(age - throwStart, openingThrow ? YETI_WARNING : YETI_THROW) : climb * Math.sin(age * 9 + s * Math.PI)
        fistPose(fistAt, side, roar, swing, age, !shielded && (s === 0 ? leftAlive : rightAlive) ? guard : 0)
        elbowPose(elbowAt, side, fistAt)
        setLimb(limbs, n++, side * YETI_BODY.shoulder[0], YETI_BODY.shoulder[1], YETI_BODY.shoulder[2], elbowAt.x, elbowAt.y, elbowAt.z, YETI_BODY.upperArmRadius)
        setLimb(limbs, n++, elbowAt.x, elbowAt.y, elbowAt.z, fistAt.x, fistAt.y, fistAt.z, YETI_BODY.forearmRadius)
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
      chunks = 0
      if (shielded) root.updateMatrixWorld()
      for (let i = 0; i < slab.slots.length; i++) {
        const chunk = slab.slots[i]
        if (!chunk.live) continue
        chunks += 1
        // In its hands, its flight waits to start.
        if (shielded) {
          chunk.age = 0
          slabPose(chunk.from, i, age - slabAt).applyMatrix4(root.matrixWorld)
        }
      }
      SLAB_UP.value = chunks > 0
      slab.step(dt, camera)

      const slide = sinceDefeat - YETI_FALL.flyS
      if (slide >= 0) {
        if (slide >= nextPuff) {
          // Its landing, then the snow coming down over it.
          groundBurst(FALL_SNOW, landX, groundFn(landX, landZ), landZ, nextPuff > 0 ? KNOCK_TRAUMA : FALL_TRAUMA)
          nextPuff += PUFF_EVERY_S
        }
        placeLumps(lumps, groundFn, landX, landZ, landYaw, slide, fall.sink)
      }
    }

    return { move, tell }
  }, [track, groundFn, camera, balls, slab, flurry])

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean, night?: 'open' | 'shut') => {
    if (w.id === 'chest') return <mesh geometry={YETI_CHEST_GEO} material={exposed ? YETI_CHEST_EXPOSED_MAT : YETI_CHEST_MAT} />
    return (
      <>
        <mesh geometry={YETI_FIST_GEO} material={YETI_FUR_MAT} scale={w.id === 'fist-r' ? [-1, 1, 1] : [1, 1, 1]} />
        {night === 'shut' && <mesh geometry={SNOWBALL_GEO} material={SNOWBALL_MAT} position={PACKED_AT} scale={PACKED_SCALE} />}
      </>
    )
  }, [])

  const body = (
    <>
      <mesh geometry={YETI_BODY_GEO} material={YETI_FUR_MAT} />
      <group ref={headRef} position={[...YETI_BODY.head]}>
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
      <instancedMesh ref={slab.ref} args={[SLAB_GEO, SLAB_MAT, YETI_SLAB.pool]} visible={active} frustumCulled={false} count={0} />
      <instancedMesh ref={flurry.ref} args={[SNOWBALL_GEO, SNOWBALL_MAT, YETI_FLURRY.pool]} visible={active} frustumCulled={false} count={0} />
      <instancedMesh ref={lumpsRef} args={[SNOW_LUMP_GEO, SNOW_LUMP_MAT, YETI_FALL.lumps]} frustumCulled={false} count={0} />
      <instancedMesh ref={carsRef} args={[TRAIN_CAR_GEO, TRAIN_CAR_MAT, YETI_BOARD.cars]} morphTargetInfluences={_shed} visible={active} frustumCulled={false} />
    </BossBase>
  )
}
