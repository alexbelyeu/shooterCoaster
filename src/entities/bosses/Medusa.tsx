import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { placeSound, sfx } from '@/audio/sfx'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { clearPetrify, PETRIFY, PETRIFY_BREAK, PETRIFY_EDGE } from '@/effects/petrify'
import { encore } from '@/levels/environments/biomes/gym/encore'
import { MEDUSA_CHALK_BURST_DEATH_STYLE, MEDUSA_SNAKE_DEATH_STYLE } from '@/effects/worldDeathStyles/gym'
import { STAR } from '@/levels/environments/biomes/gym/blockout'
import { BACKDROP } from '@/levels/environments/biomes/gym/grimeShader'
import { GYM_SCALE } from '@/levels/environments/biomes/gym/scale'
import { releaseCrawl, resetCrawl, stoneCrawl } from '@/levels/environments/biomes/gym/stoneCrawl.hot'
import { installRideDrag } from '@/track/rideDrag.hot'
import { STONE_GAZE } from '@/combat/stoneGaze'
import type { WaveRelease } from '@/entities/spawning/waveRelease'
import { shake } from './groundBurst'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { isNarrow } from '@/track/cameraFov.hot'
import { smooth } from './bossCycle.hot'
import { currentPhase, weakPointHp, type WeakPointSpec } from './bossModel'
import { MEDUSA } from './bossSpecs'
import {
  MEDUSA_BODY_GEO, MEDUSA_GAZE_GEO, MEDUSA_GAZE_MAT, MEDUSA_CROWN_HEAD_GEO, MEDUSA_CROWN_SNAKE_COLOR, MEDUSA_FALL, MEDUSA_HAIR_GEO, MEDUSA_HAIR_MAT, MEDUSA_HUB_GEO, MEDUSA_HUB_MAT, MEDUSA_LIT,
  MEDUSA_JEWELS_GEO, MEDUSA_JEWEL_MAT, MEDUSA_SKIN_MAT, MEDUSA_SNAKE_SEGMENT_GEO, MEDUSA_SNAKE_COLORS, MEDUSA_STARE_SNAKE_COLOR,
  MEDUSA_SHUT_BRIGHT, MEDUSA_SHUT_HEAD_MAT, MEDUSA_SNAKE_HEAD_GEO, MEDUSA_SNAKE_HEAD_MAT, MEDUSA_SNAKE_MAT, MEDUSA_STAR_GLOW_GEO, MEDUSA_STAR_GLOW_MAT, MEDUSA_STONE,
} from './medusaAssets'
import { createStatues, MEDUSA_BODY, MEDUSA_DEFEAT, MEDUSA_DEFEAT_BURST_YS, MEDUSA_GAZE, MEDUSA_NIGHT, SNAKE, SNAKE_LEAN, MEDUSA_HUB, type RootPose } from './medusaMotion'
import { MEDUSA_SIZE, SNAKE_SLOTS } from './bossBodies'
import {
  bendSnake, bodyPlacement, craneAcross, gazeBreak, gazeEdge, gazeEyes, gazeReach, laySnake, leanIntoView, lungeOut, nightStrike, prowlSide, riseAmount, yawToward, snakeLength, snakeHarm, snakeRadius, snakeShut,
  stoneReach, strikeLandsBetween, turnStatues,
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
/** An open snake's colour over its own (`MEDUSA_SHUT_BRIGHT` a shut one's). */
const OPEN_BRIGHT = 1.4

/** A stone snake by night. */
const STATUE = 0x4a4d50
const isAwake = (seconds: number) => seconds >= 0

/** The star's front at its hub (world), and the way it faces. */
const HUB = new THREE.Vector3(...MEDUSA_HUB)
/** Her eyes opening lets level 6's stare pests loose (#1892): the stone is on them as they land (#2260). */
const STARE_RELEASE: WaveRelease = { at: HUB }
const FACING = new THREE.Vector3(STAR.facing.x, 0, STAR.facing.z).normalize()
/** Across the star, to the right of a rider facing it. */
const ACROSS = new THREE.Vector3(FACING.z, 0, -FACING.x)
const FACING_YAW = Math.atan2(FACING.x, FACING.z)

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
const _pose: RootPose = { y: 0, z: 0, scale: 1, pitch: 0, yaw: 0 }
const _lean = new THREE.Vector3()
const _color = new THREE.Color()
const SNAKE_COLORS = SNAKE_SLOTS.map((s, i) =>
  new THREE.Color(s.phase === CROWN ? MEDUSA_CROWN_SNAKE_COLOR : s.phase === STARE ? MEDUSA_STARE_SNAKE_COLOR : MEDUSA_SNAKE_COLORS[i % MEDUSA_SNAKE_COLORS.length]))
/**
 * Climbing Gym finale: she rises out of the Starr; shoot the snakes in her curls, four and four more, then her stare turns
 * the hall to stone until both snakes framing her face are shot (#1395, #1752, #2032), then the crown snake. Beaten,
 * she turns to her own stone from the crown down and falls apart (#2326), which ends the run.
 */
export default function Medusa(props: BossProps) {
  const spineRef = useRef<THREE.InstancedMesh>(null)
  const starRef = useRef<THREE.Group>(null)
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
      across: 0,
      lunge: 0,
      spin: 0,
      burst: false,
      gazeCued: false,
      breakCued: false,
      open: [] as boolean[],
      /** By night (`MEDUSA_NIGHT`): her side snakes' turns, their eased strikes, and a clock each that stops while it is stone. */
      statues: createStatues(SNAKE_SLOTS.length),
      strikes: SNAKE_SLOTS.map(() => 0),
      clocks: SNAKE_SLOTS.map(() => 0),
      nightCued: false,
      leans: SNAKE_SLOTS.map(() => new THREE.Vector3()),
    }),
    [],
  )

  useEffect(() => {
    // Her snakes' colours exist from the mount, so the warm-up compiles their shader with them.
    spineRef.current?.setColorAt(0, _color)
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
      BACKDROP.value = 0
      MEDUSA_STONE.value.w = 0
      MEDUSA_FALL.value = 0
      clearPetrify()
    },
    [],
  )

  /** The star outline, turned by `spin`, and the hub, open by `k` 0..1, in world space. */
  const showStar = useCallback((k: number) => {
    const star = starRef.current
    const hub = hubRef.current
    if (!star || !hub) return
    star.visible = k > 0.01
    MEDUSA_STAR_GLOW_MAT.opacity = k
    MEDUSA_HUB_MAT.opacity = k * 0.85
    hub.scale.setScalar(Math.max(0.001, HUB_RADIUS * k))
    star.rotation.z = sim.spin
  }, [sim])

  // The tell: the star's points glow and turn, its hub opens.
  const tell = useCallback(
    (dt: number) => {
      sim.tell = Math.max(0, sim.tell) + dt
      const k = smooth(sim.tell / TELL_SECONDS)
      sim.spin += dt * (0.6 + 2.4 * k)
      showStar(k)
    },
    [sim, showStar],
  )

  /** Her fall: stone from the crown down, cracks, then the pieces drop as the hall's colours come back. */
  const fall = useCallback((root: THREE.Object3D, since: number) => {
    MEDUSA_STONE.value.w = stoneReach(since)
    MEDUSA_FALL.value = since
    BACKDROP.value = 1 - smooth(since - 1.6)
    if (since < MEDUSA_DEFEAT.breakS || sim.burst) return
    sim.burst = true
    for (const y of MEDUSA_DEFEAT_BURST_YS) getExplosionPool()?.explode(_p.set(0, y, 30).applyMatrix4(root.matrixWorld), MEDUSA_CHALK_BURST_DEATH_STYLE)
    shake(DEFEAT_TRAUMA)
  }, [sim])

  const pose = useCallback((root: THREE.Object3D, camera: THREE.Camera, age: number, dt: number, night: boolean) => {
    // Rise out of the hub, lean out from her second phase through her stare, draw back and duck for the crown snake; turn a little towards the rider.
    bodyPlacement(age, sim.lean, sim.duck, _pose)
    _p.subVectors(_cam, HUB)
    _pose.yaw = yawToward(_p.x * FACING.z - _p.z * FACING.x, _p.x * FACING.x + _p.z * FACING.z)
    root.rotation.order = 'YXZ'
    root.rotation.set(_pose.pitch, FACING_YAW + _pose.yaw, 0)
    root.scale.setScalar(_pose.scale * MEDUSA_SIZE)
    root.position.copy(HUB).addScaledVector(FACING, (_pose.z + sim.lunge) * MEDUSA_SIZE)
    root.position.y += _pose.y * MEDUSA_SIZE
    const narrow = isNarrow(camera)
    const ease = 1 - Math.exp(-dt / LEAN_TAU)
    const staring = sim.phaseAt[STARE] !== null
    sim.lunge += (lungeOut(age, narrow, staring) - sim.lunge) * ease
    if (narrow) {
      _p.copy(root.position)
      _p.y += MEDUSA_BODY.head[1] * MEDUSA_SIZE
      const distance = _p.distanceTo(_cam) / MEDUSA_SIZE
      const to = craneAcross(_p.project(camera).x, distance, 1 / camera.projectionMatrix.elements[0], night && !staring ? prowlSide(age) : 0)
      sim.across += (to - sim.across) * ease
      root.position.addScaledVector(ACROSS, sim.across * MEDUSA_SIZE)
    }
    root.updateMatrixWorld()

    if (!sim.placed) {
      sim.placed = true
      // Under her chest, where the star's lower points are, so the cloud never hides her face.
      getExplosionPool()?.explode(_p.copy(HUB).addScaledVector(FACING, 40 * MEDUSA_SIZE).setY(HUB.y - 100 * MEDUSA_SIZE), MEDUSA_CHALK_BURST_DEATH_STYLE)
      shake(RISE_TRAUMA)
    }

    _p.fromArray(MEDUSA_DEFEAT.crown).applyMatrix4(root.matrixWorld)
    MEDUSA_STONE.value.set(_p.x, _p.y, _p.z, 0)
    BACKDROP.value = riseAmount(age)

    // The star's glow from its tell fades as she rises.
    sim.spin += dt * 0.6
    showStar(sim.tell < 0 ? 0 : 1 - riseAmount(age))
  }, [sim, showStar])

  const move = useCallback(
    (frame: BossFrame) => {
      const { root, parts, camera, state, dt, age, sinceDefeat, retract, night } = frame
      const fighting = sinceDefeat < 0
      MEDUSA_LIT.value = night ? MEDUSA_NIGHT.lit : 1
      const phase = currentPhase(state)
      if (phase > 0 && sim.phaseAt[phase] === null) sim.phaseAt[phase] = age
      frame.harm = snakeHarm(phase, sim.phaseAt[1])
      const ducked = sim.phaseAt[CROWN] !== null
      const ease = 1 - Math.exp(-dt / LEAN_TAU)
      sim.lean += ((sim.phaseAt[1] !== null && !ducked ? 1 : 0) - sim.lean) * ease
      sim.duck += ((ducked ? 1 : 0) - sim.duck) * ease

      camera.getWorldPosition(_cam)
      if (fighting) pose(root, camera, age, dt, night)
      else fall(root, sinceDefeat)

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
        shake(GAZE_TRAUMA)
      }
      if (sinceBreak >= 0) releaseCrawl()
      if (sinceBreak >= 0 && since >= 0 && !sim.breakCued) {
        sim.breakCued = true
        shake(BREAK_TRAUMA)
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
      const glint = 0.5 + 0.9 * Math.max(0, Math.sin(age * 2.3)) ** 8
      MEDUSA_JEWEL_MAT.emissiveIntensity = glint + eyes * (4 + 1.5 * Math.sin(age * 6))

      if (!fighting) return // stone

      // The camera, root-local: what the snakes strike at.
      _camLocal.copy(_cam)
      root.worldToLocal(_camLocal)
      const narrow = isNarrow(camera)
      const follow = 1 - Math.exp(-dt / SNAKE_LEAN.tau)
      const spine = spineRef.current
      let hissed = false
      const statues = night && phase < STARE ? sim.statues : null
      if (statues) {
        turnStatues(statues, phase, state.hp, dt, smooth((age - (sim.phaseAt[phase] ?? age)) / SNAKE.emergeS) >= SNAKE_TARGET_GROWN)
        if (!sim.nightCued && statues.awake.some(isAwake)) {
          sim.nightCued = true
          eventBus.emit('wave:announce', MEDUSA_NIGHT.label)
        }
      }
      const settle = 1 - Math.exp(-dt / MEDUSA_NIGHT.poseTau)
      for (let i = 0; i < SNAKE_SLOTS.length; i++) {
        const s = SNAKE_SLOTS[i]
        const w = MEDUSA.weakPoints[i]
        const alive = weakPointHp(state, w.id) > 0
        const grown = alive ? snakeLength(s, s.phase <= phase ? sim.phaseAt[s.phase] : null, age, true) : SNAKE.stub
        const head = heads.get(w.id)
        const inPhase = alive && s.phase === phase
        // Still uncoiling inside her curls, or coiled between strikes (`snakeShut`): not a target.
        const shut = inPhase && (grown < SNAKE_TARGET_GROWN || (statues ? statues.awake[i] < 0 : snakeShut(i, age, state.hp)))
        // Before the head's material changes: it ends a hit flash, which would put the old one back.
        retract(w.id, shut)
        const open = inPhase && !shut
        if (spine && sim.open[i] !== open) {
          sim.open[i] = open
          if (night && s.phase < STARE && !open) _color.setHex(STATUE)
          else _color.copy(SNAKE_COLORS[i]).multiplyScalar(open ? OPEN_BRIGHT : MEDUSA_SHUT_BRIGHT)
          for (let k = 0; k < N; k++) spine.setColorAt(i * N + k, _color)
          spine.instanceColor!.needsUpdate = true
          // A shot one's head keeps its own through its pop.
          if (head && alive) (head.children[0] as THREE.Mesh).material = open ? MEDUSA_SNAKE_HEAD_MAT : MEDUSA_SHUT_HEAD_MAT
        }
        _a.subVectors(_camLocal, _a.fromArray(s.root)).normalize().toArray(_dir)
        const p = points[i]
        const awake = statues && inPhase ? statues.awake[i] : -1
        if (statues && inPhase) {
          if (awake >= 0) sim.clocks[i] += dt
          sim.strikes[i] += (nightStrike(awake) - sim.strikes[i]) * settle
          laySnake(s, sim.clocks[i], grown, alive, _dir, p, sim.strikes[i])
        } else laySnake(s, age, grown, alive, _dir, p)
        if (narrow) {
          const most = inPhase ? SNAKE_LEAN.most * s.length * grown : 0
          leanIntoView(_a.fromArray(p, N * 3), _camLocal, root, camera, most, _lean)
          bendSnake(p, sim.leans[i].lerp(_lean, follow))
        }
        // A vertebra per segment, stretched over it and overlapping the next.
        for (let k = 0; spine && k < N; k++) {
          if (grown < 0.02) {
            spine.setMatrixAt(i * N + k, ZERO)
            continue
          }
          _a.fromArray(p, k * 3)
          _b.fromArray(p, k * 3 + 3)
          _s.lerpVectors(_a, _b, 0.5)
          _b.sub(_a)
          const len = _b.length()
          if (len > 1e-6) _q.setFromUnitVectors(Y_AXIS, _b.divideScalar(len))
          const r = snakeRadius(s, k + 0.5) * Math.min(1, 0.4 + grown)
          spine.setMatrixAt(i * N + k, _m.compose(_s, _q, _p.set(r, len * 0.62 + r * 0.2, r)))
        }
        const part = parts.get(w.id)
        if (!part || !head) continue
        part.position.fromArray(p, N * 3)
        _b.subVectors(part.position, _b.fromArray(p, N * 3 - 3))
        if (_b.lengthSq() > 1e-6) part.quaternion.setFromUnitVectors(Z_AXIS, _b.normalize())
        head.scale.setScalar((s.phase === CROWN ? CROWN_HEAD_SCALE : 1) * Math.max(0.001, Math.min(1, grown * 1.5)))
        if (alive && grown > 0.95 && !hissed && (statues ? awake >= MEDUSA_NIGHT.strikeS && awake - dt < MEDUSA_NIGHT.strikeS : strikeLandsBetween(s, age - dt, age))) {
          hissed = true
          shake(STRIKE_TRAUMA)
          sfx().kill(0, 'hiss', placeSound(part.getWorldPosition(_p)))
        }
      }
      if (spine) spine.instanceMatrix.needsUpdate = true
    },
    [sim, points, heads, pose, fall],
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
      rigging={<instancedMesh ref={spineRef} args={[MEDUSA_SNAKE_SEGMENT_GEO, MEDUSA_SNAKE_MAT, SEGMENTS]} frustumCulled={false} />}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={MEDUSA_DEFEAT.goneS}
      defeatBurst={encore.burst}
      deathStyle={MEDUSA_SNAKE_DEATH_STYLE}
    >
      <group ref={starRef} position={HUB} rotation={[0, FACING_YAW, 0]} visible={false}>
        <mesh geometry={MEDUSA_STAR_GLOW_GEO} material={MEDUSA_STAR_GLOW_MAT} scale={STAR_RADIUS} />
        <mesh ref={hubRef} geometry={MEDUSA_HUB_GEO} material={MEDUSA_HUB_MAT} position={[0, 0, 1]} />
      </group>
    </BossBase>
  )
}
