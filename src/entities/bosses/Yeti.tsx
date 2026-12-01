import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { gameClockStep } from '@/core/gameClock'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_DEFEAT_DEATH_STYLE, SNOWBALL_DEATH_STYLE, SNOW_BURST_DEATH_STYLE, YETI_PART_DEATH_STYLE } from '@/effects/deathStyles'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { sightClear, type HeightFunction } from '@/utils/terrainNoise'
import { AURORA_DEFAULT_INTENSITY, AURORA_INTENSITY_EVENT } from '@/levels/environments/biomes/arctic/aurora'
import { BOSS_PROJECTILE_PREFIX, e2eBoss, isE2E } from '@/testing/e2eState'
import { SNOWBALL_SPLAT_EVENT } from '@/ui/hud/SnowSplat'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { setLimb } from './bossLimbs'
import { currentPhase, isExposed, weakPointHp, type WeakPointSpec } from './bossModel'
import { YETI, YETI_SNOWBALL } from './bossSpecs'
import {
  SNOWBALL_GEO, SNOWBALL_MAT, YETI_BODY_GEO, YETI_CHEST_EXPOSED_MAT, YETI_CHEST_GEO, YETI_CHEST_MAT, YETI_FIST_GEO,
  YETI_FUR_MAT, YETI_HEAD_GEO, YETI_LIMB_GEO, YETI_MOUTH_GEO, YETI_MOUTH_OFFSET,
} from './yetiAssets'
import { approachAngle, firstSlot, leadLook, pickPerch, pickSeenPerch, type Perch, type PerchInput } from './scorpionMotion.hot'
import { aimAtRider, flatForward } from './bossAim.hot'
import { inWindow, needsRelocate, timeToWindow, windowAmount, windowNowEpoch } from './bossCycle.hot'
import {
  YETI_PERCH, YETI_RISE, YETI_LAST_ROAR, YETI_ROAM, YETI_ROAR, YETI_THROW, THROW_S, chestRetracted, heldRoarT, elbowPose, fistPose, lopeAt, underFrameTop,
  passedCamera, riseOffset, snowballAt, throwArmAlive, throwSwing, toppleAngle, toppleSink, type Lope, type Point3,
} from './yetiMotion.hot'
import { YETI_BODY } from './bossBodies'

const B = YETI_BODY
const FISTS = ['fist-l', 'fist-r'] as const
const FIST_SIDE = [1, -1] as const
const TURN_TAU = 0.5
const AURORA_ROAR = 2.6
const AURORA_TELL = 2.2
const PUFF_EVERY_S = 0.5
const RISE_TRAUMA = [0.3, 450] as const
const LAND_TRAUMA = [0.12, 250] as const
const SPLAT_TRAUMA = [0.25, 300] as const
const FALL_TRAUMA = [0.7, 900] as const
const EXIT_SECONDS = YETI_RISE.toppleS + YETI_RISE.sinkS + 0.5

const _cam = new THREE.Vector3()
const _right = new THREE.Vector3()
const _up = new THREE.Vector3()
const _to = new THREE.Vector3()
const _p = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _look = new THREE.Vector3()

/**
 * Its chest in sight of the rider's eye and its head at most `top` up the frame (1 is the top edge) for the rider's look
 * and FOV now: a ridge behind a valley wall, or one up a wall over the rider, is passed over for one in view (#937).
 */
function inFrame(camera: THREE.Camera, groundFn: HeightFunction, x: number, z: number, top: number, nearer = 0): boolean {
  const ground = groundFn(x, z)
  camera.getWorldDirection(_look)
  const tanHalfFov = Math.tan(((camera as THREE.PerspectiveCamera).fov ?? 60) * (Math.PI / 360))
  const rise = ground + YETI_BODY.head[1] - _cam.y
  const pitch = Math.asin(_look.y)
  const away = Math.hypot(x - _cam.x, z - _cam.z)
  return underFrameTop(rise / away, pitch, tanHalfFov * top)
    && (nearer <= 0 || underFrameTop(rise / Math.max(away - nearer, 1), pitch, tanHalfFov * YETI_ROAM.holdTop))
    && sightClear(groundFn, _cam.x, _cam.y, _cam.z, x, ground + YETI_BODY.chest[1], z)
}

/** Its spot within `YETI_ROAM.viewAngle` of where the rider looks, and its head at most `top` up the frame. */
function inSight(camera: THREE.Camera, groundFn: HeightFunction, x: number, z: number, top: number): boolean {
  flatForward(camera, _look)
  const dx = x - _cam.x
  const dz = z - _cam.z
  return Math.abs(Math.atan2(dz * _look.x - dx * _look.z, dx * _look.x + dz * _look.z)) <= YETI_ROAM.viewAngle
    && inFrame(camera, groundFn, x, z, top)
}

const _e = new THREE.Euler()
const _one = new THREE.Vector3(1, 1, 1)

function snowBurst(x: number, y: number, z: number, trauma: readonly [number, number]) {
  getExplosionPool()?.explode(_p.set(x, y, z), SNOW_BURST_DEATH_STYLE)
  eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
}

interface Snowball {
  id: string
  live: boolean
  age: number
  prevS: number
  /** Passes the camera on its right (+1) or left (−1). */
  side: 1 | -1
  from: THREE.Vector3
  pos: THREE.Vector3
}

/** Antarctica finale: shoot its fists to stop the throws, then its chest while it roars; snowballs are bonus kills. */
export default function Yeti(props: BossProps) {
  const { id, track, groundFn, incoming, active } = props
  const camera = useThree((s) => s.camera)
  const limbsRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.Group>(null)
  const mouthRef = useRef<THREE.Mesh>(null)
  const ballsRef = useRef<THREE.InstancedMesh>(null)

  const [tellStep] = useState(gameClockStep)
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
      /** How far up the frame `input.seen` lets its head stand (one of `YETI_ROAM.pickTops`): the last ridge's, once picked. */
      top: 1 as number,
      /** How much nearer the rider may come before its head must still stand under `holdTop` (`YETI_ROAM.closeIn` while picking). */
      closeIn: 0 as number,
      lopeStart: -1,
      fromX: 0,
      fromZ: 0,
      lope: { t: 0, lift: 0 } as Lope,
      yaw: 0,
      roarEpoch: 0,
      roaring: false,
      lastPhase: false,
      throwArm: -1,
      throwStart: 0,
      thrown: false,
      nextThrow: 0,
      nextArm: 0,
      nextSide: 1 as 1 | -1,
      throws: 0,
      tell: -1,
      nextPuff: 0,
      fell: false,
      fist: { x: 0, y: 0, z: 0 } as Point3,
      elbow: { x: 0, y: 0, z: 0 } as Point3,
      balls: Array.from({ length: YETI_THROW.pool }, (_, i): Snowball => ({
        id: `${BOSS_PROJECTILE_PREFIX}${id}:${i}`,
        live: false,
        age: 0,
        prevS: 0,
        side: 1,
        from: new THREE.Vector3(),
        pos: new THREE.Vector3(),
      })),
    }),
    [id],
  )

  const input = useMemo<PerchInput>(
    () => ({
      index: buildTrackIndex(track),
      avoid: [],
      camera: { x: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
      seen: (x, z) => inFrame(camera, groundFn, x, z, sim.top, sim.closeIn),
    }),
    [track, groundFn, camera, sim],
  )

  const layBalls = useCallback(() => {
    const mesh = ballsRef.current
    if (!mesh) return
    let n = 0
    for (let i = 0; i < sim.balls.length; i++) {
      const b = sim.balls[i]
      if (!b.live) continue
      _q.setFromEuler(_e.set(b.age * (4 + i), b.age * (3 + i * 0.5), 0))
      mesh.setMatrixAt(n++, _m.compose(b.pos, _q, _one))
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  }, [sim])

  const dropBall = useCallback((b: Snowball) => {
    b.live = false
    unregisterCollisionTarget(b.id)
  }, [])

  const shootBall = useCallback(
    (b: Snowball) => {
      if (!b.live) return
      dropBall(b)
      // A normal kill with no pop: it vanishes on the hit.
      scoreKill(YETI_SNOWBALL.score)
      emitKill(b.pos.clone(), YETI_SNOWBALL.score, SNOWBALL_DEATH_STYLE)
      layBalls()
    },
    [dropBall, layBalls],
  )

  const throwBall = useCallback(
    (from: THREE.Object3D) => {
      const b = sim.balls.find((s) => !s.live)
      if (!b) return
      from.getWorldPosition(b.from)
      b.pos.copy(b.from)
      b.live = true
      b.age = 0
      b.prevS = 0
      b.side = sim.nextSide
      sim.nextSide = -sim.nextSide as 1 | -1
      registerCollisionTarget({
        id: b.id,
        getPosition: () => b.pos,
        radiusSq: YETI_SNOWBALL.radius * YETI_SNOWBALL.radius,
        onHit: () => shootBall(b),
      })
    },
    [sim, shootBall],
  )

  useEffect(() => {
    if (isE2E) e2eBoss.projectiles = () => sim.balls.filter((b) => b.live).map((b) => b.pos)
    return () => {
      for (const b of sim.balls) if (b.live) dropBall(b)
      eventBus.emit(AURORA_INTENSITY_EVENT, AURORA_DEFAULT_INTENSITY)
      if (isE2E) e2eBoss.projectiles = null
    }
  }, [sim, dropBall])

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
      let seen = false
      for (let c = 0; c < 2 && !seen; c++) {
        sim.closeIn = c === 0 ? YETI_ROAM.closeIn : 0
        for (let i = 0; i < YETI_ROAM.pickTops.length && !seen; i++) {
          sim.top = YETI_ROAM.pickTops[i]
          seen = pickSeenPerch(sim.perch, input, YETI_PERCH)
        }
      }
      sim.closeIn = 0
      if (!seen && !pickPerch(sim.perch, input, YETI_PERCH)) firstSlot(sim.perch, input, YETI_PERCH)
      input.forwardX = lookX
      input.forwardZ = lookZ
    },
    [camera, sim, input],
  )

  // The tell runs before BossBase's frame does.
  useFrame(() => {
    if (!incoming || active) return
    // Game time, like BossBase: a pause or the end of the run holds it, slow-mo slows it.
    const dt = tellStep()
    if (sim.tell < 0) {
      sim.tell = 0
      eventBus.emit(AURORA_INTENSITY_EVENT, AURORA_TELL)
    }
    sim.tell += dt
    aim(dt, true)
    if (sim.tell >= sim.nextPuff) {
      sim.nextPuff += PUFF_EVERY_S
      getExplosionPool()?.explode(_p.set(sim.perch.x, groundFn(sim.perch.x, sim.perch.z) + 40, sim.perch.z), SNOW_BURST_DEATH_STYLE)
    }
  })

  const move = useCallback(
    ({ root, parts, state, dt, age, sinceDefeat, retract }: BossFrame) => {
      const limbs = limbsRef.current
      const head = headRef.current
      const mouth = mouthRef.current
      if (!limbs || !head || !mouth) return
      const fighting = sinceDefeat < 0
      aim(dt, false)

      const lastPhase = currentPhase(state) === 1
      if (lastPhase && !sim.lastPhase) {
        sim.lastPhase = true
        sim.roarEpoch = windowNowEpoch(YETI_LAST_ROAR, age)
        sim.throwArm = -1
      }
      const chestHp = weakPointHp(state, 'chest')
      if (chestHp < sim.chestHp) sim.chestHitAt = age
      sim.chestHp = chestHp
      const roarT = heldRoarT(lastPhase, age - sim.roarEpoch, age - sim.chestHitAt)
      sim.roarEpoch = age - roarT
      const roarW = lastPhase ? YETI_LAST_ROAR : YETI_ROAR
      const roaring = fighting && inWindow(roarW, roarT)
      if (roaring !== sim.roaring) {
        sim.roaring = roaring
        eventBus.emit(AURORA_INTENSITY_EVENT, roaring ? AURORA_ROAR : AURORA_DEFAULT_INTENSITY)
      }
      retract('chest', chestRetracted(lastPhase, roarT))

      const hp = weakPointHp(state, FISTS[0]) + weakPointHp(state, FISTS[1]) + weakPointHp(state, 'chest')
      if (!sim.placed) {
        sim.headed = false
        aim(0, true, true)
        sim.anchorX = sim.perch.x
        sim.anchorZ = sim.perch.z
        sim.holdStart = age
        sim.seenAt = age
      } else if (sim.lopeStart >= 0 || hp < sim.hp || inSight(camera, groundFn, sim.anchorX, sim.anchorZ, Math.max(YETI_ROAM.holdTop, sim.top))) {
        sim.seenAt = age
      }
      sim.hp = hp
      const lost = age - sim.seenAt >= YETI_ROAM.unseenS
      // The rider closing in will soon have its head over the top of the frame: on before it does, roar or not.
      const crowded = sim.placed && fighting && sim.lopeStart < 0 && sim.throwArm < 0 && age - sim.holdStart >= YETI_ROAM.unseenS
        && !inFrame(camera, groundFn, sim.anchorX, sim.anchorZ, YETI_ROAM.holdTop, YETI_ROAM.closeIn)
      // A roar the rider can't see is no use: lost, it lopes on even through one.
      if (sim.placed && fighting && sim.lopeStart < 0 && sim.throwArm < 0 && (lost || crowded || (!roaring && timeToWindow(roarW, roarT) > YETI_ROAM.lopeS))) {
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

      const target = Math.atan2(_cam.x - x, _cam.z - z)
      sim.yaw = sim.placed ? approachAngle(sim.yaw, target, 1 - Math.exp(-dt / TURN_TAU)) : target
      const cy = Math.cos(sim.yaw)
      const sy = Math.sin(sim.yaw)
      // On the snow under its feet, not on a crest under its middle.
      const centre = groundFn(x, z)
      const ground = Math.max((centre + groundFn(x + 112 * cy, z - 112 * sy) + groundFn(x - 112 * cy, z + 112 * sy)) / 3, centre - 60)
      root.rotation.order = 'YXZ'
      root.rotation.y = sim.yaw
      root.rotation.x = toppleAngle(sinceDefeat)
      root.position.set(x, ground + riseOffset(age) + lift + toppleSink(sinceDefeat), z)
      if (!sim.placed) {
        sim.placed = true
        snowBurst(x, centre, z, RISE_TRAUMA)
      }

      if (fighting && sim.throwArm < 0 && !roaring && sim.lopeStart < 0 && age >= Math.max(sim.nextThrow, YETI_RISE.riseS)
        && sim.throws < YETI_SNOWBALL.max && timeToWindow(roarW, roarT) > THROW_S) {
        const arm = throwArmAlive(sim.nextArm, weakPointHp(state, FISTS[0]) > 0, weakPointHp(state, FISTS[1]) > 0)
        if (arm >= 0) {
          sim.throwArm = arm
          sim.throwStart = age
          sim.thrown = false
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
          throwBall(fist)
        }
        if (sim.throwArm >= 0 && u >= THROW_S) {
          sim.throwArm = -1
          sim.nextThrow = age + YETI_THROW.gapS
        }
      }

      const roar = fighting ? windowAmount(roarW, roarT) : 0
      head.rotation.x = -B.roarTilt * roar + Math.sin(age * 1.3) * 0.04
      mouth.scale.y = 0.3 + 1.5 * roar
      let n = 0
      for (let s = 0; s < 2; s++) {
        const side = FIST_SIDE[s]
        const swing = sim.throwArm === s ? throwSwing(age - sim.throwStart) : 0
        fistPose(sim.fist, side, roar, swing, age)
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

      // Aimed beside where the camera is now, not where it was at the throw, so each one passes the rider.
      _right.setFromMatrixColumn(camera.matrixWorld, 0)
      _up.setFromMatrixColumn(camera.matrixWorld, 1)
      for (const b of sim.balls) {
        if (!b.live) continue
        b.age += dt
        const s = b.age / YETI_THROW.flightS
        _to.copy(_cam).addScaledVector(_right, b.side * YETI_THROW.side).addScaledVector(_up, -YETI_THROW.drop)
        snowballAt(b.pos, b.from, _to, s)
        if (passedCamera(b.prevS, s)) {
          eventBus.emit(CAMERA_TRAUMA_EVENT, SPLAT_TRAUMA[0], SPLAT_TRAUMA[1])
          eventBus.emit(SNOWBALL_SPLAT_EVENT, b.side)
        }
        b.prevS = s
        if (s >= 1 + YETI_THROW.overshoot) dropBall(b)
      }
      layBalls()

      if (!fighting && !sim.fell && sinceDefeat >= YETI_RISE.toppleS) {
        sim.fell = true
        const back = 650 // its head and shoulders land behind it
        snowBurst(x - sy * back, groundFn(x - sy * back, z - cy * back), z - cy * back, FALL_TRAUMA)
        snowBurst(x, ground, z, FALL_TRAUMA)
      }
    },
    [aim, camera, groundFn, sim, throwBall, dropBall, layBalls],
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
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={EXIT_SECONDS}
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
      deathStyle={YETI_PART_DEATH_STYLE}
    >
      <instancedMesh ref={ballsRef} args={[SNOWBALL_GEO, SNOWBALL_MAT, YETI_THROW.pool]} visible={active} frustumCulled={false} count={0} />
    </BossBase>
  )
}
