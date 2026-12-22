import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { clearPetrify, PETRIFY, PETRIFY_BREAK, PETRIFY_EDGE } from '@/effects/petrify'
import { BOSS_DEFEAT_DEATH_STYLE } from '@/effects/deathStyles'
import { MEDUSA_CHALK_BURST_DEATH_STYLE, MEDUSA_SNAKE_DEATH_STYLE } from '@/effects/worldDeathStyles/gym'
import { STAR } from '@/levels/environments/biomes/gym/blockout'
import { GYM_SCALE } from '@/levels/environments/biomes/gym/scale'
import { releaseCrawl, resetCrawl, stoneCrawl } from '@/levels/environments/biomes/gym/stoneCrawl.hot'
import { installRideDrag } from '@/track/rideDrag.hot'
import { STONE_GAZE } from '@/combat/stoneGaze'
import type { WaveRelease } from '@/entities/spawning/waveRelease'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { isNarrow } from './bossAim.hot'
import { smooth } from './bossCycle.hot'
import { currentPhase, weakPointHp, type WeakPointSpec } from './bossModel'
import { MEDUSA } from './bossSpecs'
import {
  MEDUSA_ARM_GEO, MEDUSA_BODY_GEO, MEDUSA_GAZE_GEO, MEDUSA_GAZE_MAT, MEDUSA_HAND_GEOS, MEDUSA_CROWN_HEAD_GEO, MEDUSA_CROWN_SNAKE_COLOR, MEDUSA_HAIR_GEO, MEDUSA_HAIR_MAT, MEDUSA_HUB_GEO, MEDUSA_HUB_MAT,
  MEDUSA_JEWELS_GEO, MEDUSA_JEWEL_MAT, MEDUSA_SKIN_MAT, MEDUSA_SNAKE_SEGMENT_GEO, MEDUSA_SNAKE_COLORS, MEDUSA_STARE_SNAKE_COLOR,
  MEDUSA_SNAKE_HEAD_GEO, MEDUSA_SNAKE_HEAD_MAT, MEDUSA_SNAKE_MAT, MEDUSA_STAR_GLOW_GEO, MEDUSA_STAR_GLOW_MAT,
} from './medusaAssets'
import { MEDUSA_ARM, MEDUSA_DEFEAT, MEDUSA_DEFEAT_BURST_YS, MEDUSA_GAZE, MEDUSA_RISE, SNAKE, SNAKE_LEAN, MEDUSA_HUB, type RootPose } from './medusaMotion'
import { MEDUSA_SIZE, SNAKE_SLOTS } from './bossBodies'
import {
  armPlant, bendSnake, bodyPlacement, defeatSink, gazeBreak, gazeEdge, gazeEyes, gazeReach, handBasis, hubToRoot, laughShake, laySnake, leanIntoView, yawToward, snakeLength, snakeRadius, snakeShut, solveArm,
  strikeLandsBetween,
} from './medusaMotion.hot'

const N = SNAKE.segments
const SEGMENTS = SNAKE_SLOTS.length * N
const TELL_SECONDS = MEDUSA.tell.seconds
/**
 * Phase 0's snakes uncoil as she starts rising, so they are targets while the car comes round the helix to her (#1033):
 * from halfway through the rise they were targets only once she had risen, 1.8 s into a 10 s fight.
 */
const FIRST_SNAKES_AT = 0
const CROWN_HEAD_SCALE = 1.5
/** A snake becomes a target once it is this far out of her curls. */
const SNAKE_TARGET_GROWN = 0.8
const LEAN_TAU = 0.35
const STAR_RADIUS = STAR.radius * GYM_SCALE
const HUB_RADIUS = 34 * MEDUSA_SIZE
const RISE_TRAUMA = [0.35, 500] as const
const STRIKE_TRAUMA = [0.1, 160] as const
const DEFEAT_TRAUMA = [0.6, 900] as const
const GAZE_TRAUMA = [0.3, 700] as const
const BREAK_TRAUMA = [0.45, 600] as const
/** Her phases: two of snakes, her stare (its two snakes, #1395, #1752), the crown snake. */
const STARE = 2
const CROWN = 3
const EXIT_SECONDS = MEDUSA_DEFEAT.laughS + MEDUSA_DEFEAT.sinkS + 0.6

/** The star's front at its hub (world), and the way it faces. */
const HUB = new THREE.Vector3(...MEDUSA_HUB)
/** Her eyes opening lets level 6's stare pests loose (#1892): the stone is on them as they land (#2260). */
const STARE_RELEASE: WaveRelease = { at: HUB }
const FACING = new THREE.Vector3(STAR.facing.x, 0, STAR.facing.z).normalize()
const FACING_YAW = Math.atan2(FACING.x, FACING.z)

const STAR_GOLD = MEDUSA_STAR_GLOW_MAT.color.clone()
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _s = new THREE.Vector3()
const _cam = new THREE.Vector3()
const _camLocal = new THREE.Vector3()
const _p = new THREE.Vector3()
const _dir: [number, number, number] = [0, 0, 1]
const _place = { y: 0, z: 0, scale: 1, pitch: 0 }
const _pose: RootPose = { y: 0, z: 0, scale: 1, pitch: 0, yaw: 0, roll: 0 }
const _lean = new THREE.Vector3()
const SIDES = [-1, 1] as const
const _shoulder = [0, 0, 0]
const _target = [0, 0, 0]
const _grip = [0, 0, 0]
const _wall = [0, 0, 0]
const _pole = [0, 0, 0]
const _elbow = [0, 0, 0]
const _wrist = [0, 0, 0]
const _handX = [0, 0, 0]
const _handY = [0, 0, 0]
const _handZ = [0, 0, 0]

/** Arm bone `i` of `arms` from `from` to `to`, `radius` thick at its root. */
function layBone(arms: THREE.InstancedMesh, i: number, from: readonly number[], to: readonly number[], radius: number) {
  _a.fromArray(from)
  _b.fromArray(to).sub(_a)
  const len = _b.length()
  if (len > 1e-6) _q.setFromUnitVectors(Y_AXIS, _b.divideScalar(len))
  arms.setMatrixAt(i, _m.compose(_a, _q, _s.set(radius, len, radius)))
}

/**
 * Climbing Gym finale: she rises out of the Starr; shoot the snakes in her curls, four and four more, then her stare turns
 * the hall to stone until both snakes framing her face are shot (#1395, #1752, #2032), then the crown snake; her fall
 * ends the run.
 */
export default function Medusa(props: BossProps) {
  const spineRef = useRef<THREE.InstancedMesh>(null)
  const armsRef = useRef<THREE.InstancedMesh>(null)
  const hands = useRef<(THREE.Mesh | null)[]>([null, null]).current
  const starRef = useRef<THREE.Group>(null)
  const starSpinRef = useRef<THREE.Group>(null)
  const hubRef = useRef<THREE.Mesh>(null)
  const gazeRef = useRef<THREE.Mesh>(null)
  const heads = useRef(new Map<string, THREE.Group>()).current
  const points = useMemo(() => SNAKE_SLOTS.map(() => new Float32Array((N + 1) * 3)), [])

  const sim = useMemo(
    () => ({
      tell: -1,
      placed: false,
      phaseAt: [FIRST_SNAKES_AT, null, null, null] as (number | null)[],
      lean: 0,
      duck: 0,
      spin: 0,
      burst: false,
      gazeCued: false,
      breakCued: false,
      leans: SNAKE_SLOTS.map(() => new THREE.Vector3()),
    }),
    [],
  )

  useEffect(() => {
    const spine = spineRef.current
    if (!spine) return
    const color = new THREE.Color()
    SNAKE_SLOTS.forEach((s, i) => {
      color.set(s.phase === CROWN ? MEDUSA_CROWN_SNAKE_COLOR : s.phase === STARE ? MEDUSA_STARE_SNAKE_COLOR : MEDUSA_SNAKE_COLORS[i % MEDUSA_SNAKE_COLORS.length])
      for (let k = 0; k < N; k++) {
        spine.setColorAt(i * N + k, color)
        spine.setMatrixAt(i * N + k, ZERO)
      }
    })
    spine.instanceMatrix.needsUpdate = true
    if (spine.instanceColor) spine.instanceColor.needsUpdate = true
  }, [])

  useEffect(() => {
    // The stone's crawl (#1627) frees the car when her stare breaks.
    resetCrawl()
    installRideDrag(stoneCrawl)
    return () => {
      installRideDrag(null)
      resetCrawl()
    }
  }, [])

  useEffect(
    () => () => {
      MEDUSA_STAR_GLOW_MAT.opacity = 0
      MEDUSA_HUB_MAT.opacity = 0
      MEDUSA_JEWEL_MAT.emissiveIntensity = 1.6
      MEDUSA_GAZE_MAT.opacity = 0
      clearPetrify()
    },
    [],
  )

  /** The star outline (glow 0..1, turned by `spin`) and the hub's opening (0..1), in world space. */
  const showStar = useCallback((glow: number, open: number, flash: number) => {
    const star = starRef.current
    const hub = hubRef.current
    if (!star || !hub) return
    star.visible = glow > 0.01 || open > 0.01
    MEDUSA_STAR_GLOW_MAT.opacity = Math.min(1, glow)
    MEDUSA_STAR_GLOW_MAT.color.copy(STAR_GOLD).multiplyScalar(1 + 1.5 * flash)
    MEDUSA_HUB_MAT.opacity = Math.min(1, open) * 0.85
    hub.scale.setScalar(Math.max(0.001, HUB_RADIUS * open))
    if (starSpinRef.current) starSpinRef.current.rotation.z = sim.spin
  }, [sim])

  // The tell: the star's points glow and turn, its hub opens.
  const tell = useCallback(
    (dt: number) => {
      sim.tell = Math.max(0, sim.tell) + dt
      const k = smooth(sim.tell / TELL_SECONDS)
      sim.spin += dt * (0.6 + 2.4 * k)
      showStar(k, k, 0)
    },
    [sim, showStar],
  )

  const move = useCallback(
    ({ root, parts, camera, state, dt, age, sinceDefeat, retract }: BossFrame) => {
      const fighting = sinceDefeat < 0
      const phase = currentPhase(state)
      if (phase > 0 && sim.phaseAt[phase] === null) sim.phaseAt[phase] = age
      const ducked = sim.phaseAt[CROWN] !== null
      const ease = 1 - Math.exp(-dt / LEAN_TAU)
      sim.lean += ((sim.phaseAt[1] !== null && !ducked ? 1 : 0) - sim.lean) * ease
      sim.duck += ((ducked ? 1 : 0) - sim.duck) * ease

      // Rise out of the hub, lean out from her second phase through her stare, draw back and duck for the crown snake, laugh and sink back on defeat; turn a little towards the rider.
      bodyPlacement(age, sim.lean, sim.duck, sinceDefeat, _place)
      camera.getWorldPosition(_cam)
      _p.subVectors(_cam, HUB)
      const yaw = yawToward(_p.x * FACING.z - _p.z * FACING.x, _p.x * FACING.x + _p.z * FACING.z)
      const shake = laughShake(sinceDefeat)
      root.rotation.order = 'YXZ'
      root.rotation.set(_place.pitch + shake * 0.03, FACING_YAW + yaw, shake * 0.04)
      root.scale.setScalar(_place.scale * MEDUSA_SIZE)
      root.position.copy(HUB).addScaledVector(FACING, _place.z * MEDUSA_SIZE)
      root.position.y += (_place.y + Math.abs(shake) * 4) * MEDUSA_SIZE
      root.updateMatrixWorld()

      // Her arms: her hands pinned to the wall beside her (from late in her rise until she sinks), elbows solved to them.
      _pose.y = _place.y + Math.abs(shake) * 4
      _pose.z = _place.z
      _pose.scale = _place.scale
      _pose.pitch = _place.pitch + shake * 0.03
      _pose.yaw = yaw
      _pose.roll = shake * 0.04
      const plant = armPlant(age, sinceDefeat)
      const arms = armsRef.current
      hubToRoot(0, 0, 1, _pose, _wall, false)
      for (let i = 0; i < 2; i++) {
        const side = SIDES[i]
        const { shoulder, grip, rest, pole } = MEDUSA_ARM
        _shoulder[0] = side * shoulder[0]
        _shoulder[1] = shoulder[1]
        _shoulder[2] = shoulder[2]
        _pole[0] = side * pole[0]
        _pole[1] = pole[1]
        _pole[2] = pole[2]
        hubToRoot(side * grip[0], grip[1], grip[2], _pose, _grip)
        _target[0] = side * rest[0] + (_grip[0] - side * rest[0]) * plant
        _target[1] = rest[1] + (_grip[1] - rest[1]) * plant
        _target[2] = rest[2] + (_grip[2] - rest[2]) * plant
        solveArm(_shoulder, _target, _pole, MEDUSA_ARM.upper, MEDUSA_ARM.fore, _elbow, _wrist)
        if (arms) {
          layBone(arms, i * 2, _shoulder, _elbow, MEDUSA_ARM.upperRadius)
          layBone(arms, i * 2 + 1, _elbow, _wrist, MEDUSA_ARM.foreRadius)
        }
        // The hand on the wrist: its back turned from the rider to out of the wall as it plants, its fingers along the forearm.
        const hand = hands[i]
        if (!hand) continue
        handBasis(_wall, _elbow, _wrist, plant, _handX, _handY, _handZ)
        hand.position.fromArray(_wrist)
        hand.quaternion.setFromRotationMatrix(_m.set(
          _handX[0], _handY[0], _handZ[0], 0,
          _handX[1], _handY[1], _handZ[1], 0,
          _handX[2], _handY[2], _handZ[2], 0,
          0, 0, 0, 1,
        ))
      }
      if (arms) arms.instanceMatrix.needsUpdate = true

      if (!sim.placed) {
        sim.placed = true
        // Under her chest, where the star's lower points are, so the cloud never hides her face.
        getExplosionPool()?.explode(_p.copy(HUB).addScaledVector(FACING, 40 * MEDUSA_SIZE).setY(HUB.y - 100 * MEDUSA_SIZE), MEDUSA_CHALK_BURST_DEATH_STYLE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, RISE_TRAUMA[0], RISE_TRAUMA[1])
      }

      // The star: its tell's glow fades as she rises; on defeat it spins and flashes while she sinks into the hub.
      const sunk = defeatSink(sinceDefeat)
      sim.spin += dt * (fighting ? 0.6 : 9)
      const fade = sim.tell < 0 ? 0 : 1 - smooth(age / MEDUSA_RISE.riseS)
      const defeatGlow = fighting ? 0 : 1 - smooth((sinceDefeat - MEDUSA_DEFEAT.laughS - MEDUSA_DEFEAT.sinkS) / 0.5)
      const flash = fighting ? 0 : 0.5 + 0.5 * Math.sin(sinceDefeat * 24)
      showStar(Math.max(fade, defeatGlow), Math.max(fade, fighting ? 0 : sunk * defeatGlow), flash)
      if (!fighting && !sim.burst) {
        sim.burst = true
        for (const y of MEDUSA_DEFEAT_BURST_YS) getExplosionPool()?.explode(_p.set(0, y, 30).applyMatrix4(root.matrixWorld), MEDUSA_CHALK_BURST_DEATH_STYLE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, DEFEAT_TRAUMA[0], DEFEAT_TRAUMA[1])
      }

      // Her stare (#1395): two snakes rear either side of her face, her jewels light and her eyes open, the stone spreads out from her
      // over the hall, the rails and the car, grey closing in from the screen's edges, until both snakes are shot (#1752)
      // and it cracks off out from her again.
      const stareAt = sim.phaseAt[STARE]
      const breakAt = sim.phaseAt[CROWN] ?? (fighting ? null : age - sinceDefeat)
      const since = stareAt === null ? -1 : age - stareAt
      const sinceBreak = breakAt === null ? -1 : age - breakAt
      if (since >= 0 && !sim.gazeCued) {
        sim.gazeCued = true
        eventBus.emit('wave:announce', MEDUSA_GAZE.label)
        eventBus.emit(STONE_GAZE.event, STARE_RELEASE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, GAZE_TRAUMA[0], GAZE_TRAUMA[1])
      }
      if (sinceBreak >= 0) releaseCrawl()
      if (sinceBreak >= 0 && since >= 0 && !sim.breakCued) {
        sim.breakCued = true
        eventBus.emit(CAMERA_TRAUMA_EVENT, BREAK_TRAUMA[0], BREAK_TRAUMA[1])
      }
      const broken = gazeBreak(sinceBreak)
      const reach = broken >= MEDUSA_GAZE.reach ? 0 : gazeReach(since)
      PETRIFY.value.set(HUB.x, HUB.y, HUB.z, reach)
      PETRIFY_BREAK.value = broken
      PETRIFY_EDGE.value = gazeEdge(reach, broken, _cam.distanceTo(HUB))
      const eyes = gazeEyes(since, sinceBreak)
      MEDUSA_GAZE_MAT.opacity = eyes * (0.75 + 0.25 * Math.sin(age * 9))
      if (gazeRef.current) gazeRef.current.visible = eyes > 0.01

      // The jewels glint now and then, and blaze while she stares.
      const glint = 1.4 + 2.2 * Math.max(0, Math.sin(age * 2.3)) ** 8
      MEDUSA_JEWEL_MAT.emissiveIntensity = glint + eyes * (4 + 1.5 * Math.sin(age * 6))

      // The camera, root-local: what the snakes strike at.
      _camLocal.copy(_cam)
      root.worldToLocal(_camLocal)
      const narrow = isNarrow(camera)
      const follow = 1 - Math.exp(-dt / SNAKE_LEAN.tau)
      const spine = spineRef.current
      let hissed = false
      for (let i = 0; i < SNAKE_SLOTS.length; i++) {
        const s = SNAKE_SLOTS[i]
        const w = MEDUSA.weakPoints[i]
        const alive = weakPointHp(state, w.id) > 0
        const grown = alive ? snakeLength(s, s.phase <= phase ? sim.phaseAt[s.phase] : null, age, true) : SNAKE.stub * (1 - sunk)
        // Still uncoiling inside her curls, or coiled between strikes (`snakeShut`): not a target.
        retract(w.id, fighting && alive && s.phase === phase && (grown < SNAKE_TARGET_GROWN || snakeShut(i, age, state.hp)))
        _b.set(_camLocal.x - s.root[0], _camLocal.y - s.root[1], _camLocal.z - s.root[2]).normalize()
        _dir[0] = _b.x
        _dir[1] = _b.y
        _dir[2] = _b.z
        const p = points[i]
        laySnake(s, age, grown, alive, _dir, p)
        if (narrow) {
          if (fighting && alive && s.phase === phase) leanIntoView(_a.fromArray(p, N * 3), _camLocal, root, camera, SNAKE_LEAN.most * s.length * grown, _lean)
          else _lean.set(0, 0, 0)
          bendSnake(p, sim.leans[i].lerp(_lean, follow))
        }
        // A vertebra per segment, stretched over it and overlapping the next.
        for (let k = 0; spine && k < N; k++) {
          if (grown < 0.02) {
            spine.setMatrixAt(i * N + k, ZERO)
            continue
          }
          _a.set(p[k * 3], p[k * 3 + 1], p[k * 3 + 2])
          _b.set(p[k * 3 + 3], p[k * 3 + 4], p[k * 3 + 5])
          _s.addVectors(_a, _b).multiplyScalar(0.5)
          _b.sub(_a)
          const len = _b.length()
          if (len > 1e-6) _q.setFromUnitVectors(Y_AXIS, _b.divideScalar(len))
          const r = snakeRadius(s, k + 0.5) * Math.min(1, 0.4 + grown)
          spine.setMatrixAt(i * N + k, _m.compose(_s, _q, _p.set(r, len * 0.62 + r * 0.2, r)))
        }
        const part = parts.get(w.id)
        const head = heads.get(w.id)
        if (!part || !head) continue
        part.position.set(p[N * 3], p[N * 3 + 1], p[N * 3 + 2])
        _b.set(p[N * 3] - p[N * 3 - 3], p[N * 3 + 1] - p[N * 3 - 2], p[N * 3 + 2] - p[N * 3 - 1])
        if (_b.lengthSq() > 1e-6) part.quaternion.setFromUnitVectors(Z_AXIS, _b.normalize())
        head.scale.setScalar((s.phase === CROWN ? CROWN_HEAD_SCALE : 1) * Math.max(0.001, Math.min(1, grown * 1.5)))
        if (fighting && alive && grown > 0.95 && !hissed && strikeLandsBetween(s, age - dt, age)) {
          hissed = true
          eventBus.emit(CAMERA_TRAUMA_EVENT, STRIKE_TRAUMA[0], STRIKE_TRAUMA[1])
          sfx().kill(0, 'hiss', placeSound(part.getWorldPosition(_p)))
        }
      }
      if (spine) spine.instanceMatrix.needsUpdate = true
    },
    [sim, points, heads, hands, showStar],
  )

  const renderWeakPoint = useCallback(
    (w: WeakPointSpec) => (
      <group ref={(g) => { if (g) heads.set(w.id, g); else heads.delete(w.id) }} scale={0.001}>
        <mesh geometry={w.id === 'crown' ? MEDUSA_CROWN_HEAD_GEO : MEDUSA_SNAKE_HEAD_GEO} material={MEDUSA_SNAKE_HEAD_MAT} />
      </group>
    ),
    [heads],
  )

  const body = (
    <>
      <mesh geometry={MEDUSA_BODY_GEO} material={MEDUSA_SKIN_MAT} />
      <mesh geometry={MEDUSA_HAIR_GEO} material={MEDUSA_HAIR_MAT} />
      <mesh geometry={MEDUSA_JEWELS_GEO} material={MEDUSA_JEWEL_MAT} />
      <mesh ref={gazeRef} geometry={MEDUSA_GAZE_GEO} material={MEDUSA_GAZE_MAT} visible={false} />
    </>
  )

  return (
    <BossBase
      {...props}
      spec={MEDUSA}
      move={move}
      tell={tell}
      body={body}
      rigging={
        <>
          <instancedMesh ref={spineRef} args={[MEDUSA_SNAKE_SEGMENT_GEO, MEDUSA_SNAKE_MAT, SEGMENTS]} frustumCulled={false} />
          <instancedMesh ref={armsRef} args={[MEDUSA_ARM_GEO, MEDUSA_SKIN_MAT, 4]} frustumCulled={false} />
          {MEDUSA_HAND_GEOS.map((geo, i) => (
            <mesh key={i} ref={(m) => { hands[i] = m }} geometry={geo} material={MEDUSA_SKIN_MAT} />
          ))}
        </>
      }
      renderWeakPoint={renderWeakPoint}
      exitSeconds={EXIT_SECONDS}
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
      deathStyle={MEDUSA_SNAKE_DEATH_STYLE}
    >
      <group ref={starRef} position={HUB} rotation={[0, FACING_YAW, 0]} visible={false}>
        <group ref={starSpinRef}>
          <mesh geometry={MEDUSA_STAR_GLOW_GEO} material={MEDUSA_STAR_GLOW_MAT} scale={STAR_RADIUS} />
        </group>
        <mesh ref={hubRef} geometry={MEDUSA_HUB_GEO} material={MEDUSA_HUB_MAT} position={[0, 0, 1]} />
      </group>
    </BossBase>
  )
}
