import { getCollisionTargets } from '@/combat/CollisionManager'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_DEFEAT_DEATH_STYLE, GUARDIAN_BREAK_DEATH_STYLE, GUARDIAN_DUST_CLOUD_DEATH_STYLE } from '@/effects/deathStyles'
import { GUARDIAN_DUST_DEATH_STYLE, GUARDIAN_PART_DEATH_STYLE, RUBBLE_DEATH_STYLE } from '@/effects/worldDeathStyles/jungle'
import { GUARDIAN_SITE } from '@/levels/environments/biomes/jungle/config'
import { distanceAtT } from '@/track/arcLength.hot'
import { DARK_GATE } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { currentPhase, type WeakPointSpec } from './bossModel'
import { GUARDIAN_BODY } from './bossBodies'
import { useBossProjectiles, type BossProjectileKind } from './bossProjectiles'
import { GUARDIAN_RUBBLE, TEMPLE_GUARDIAN } from './bossSpecs'
import {
  GUARDIAN_ARM_GEO, GUARDIAN_BODY_GEO, GUARDIAN_GLYPH_MAT, GUARDIAN_GLYPH_OPEN_GEO, GUARDIAN_GLYPH_SHUT_GEO, GUARDIAN_JAW_AT,
  GUARDIAN_JAW_GEO, GUARDIAN_MOUTH_GEO, GUARDIAN_RUBBLE_GEO, GUARDIAN_STONE_MAT, GUARDIAN_THROAT_GEO, GUARDIAN_THROAT_MAT,
} from './guardianAssets'
import {
  GUARDIAN_BREAK_POINTS, GUARDIAN_DEFEAT, GUARDIAN_DIVE, GUARDIAN_DUST_ALONG, GUARDIAN_LEAN, GUARDIAN_RUBBLE_FLIGHT, GUARDIAN_SCALE,
  GUARDIAN_THROAT_BREAK_POINTS, GUARDIAN_THROAT_DEFEAT, GUARDIAN_THROAT_DUST_ALONG, crumbleSink, crumbleTilt, guardianShut, heartOnBrow,
  heartRadius, jawAngle, leanTarget, nextStance, riseOffset,
  slamImpactBetween, slamRaise, stanceOffset, stanceSwapped, throatFall, throatRecoil, type GuardianStance,
} from './guardianMotion.hot'
import { guardianThroat } from './guardianThroat'

const B = GUARDIAN_BODY
const SIDES = [1, -1] as const
const WEAK_POINTS = TEMPLE_GUARDIAN.weakPoints
/** Its arms' swing about the shoulder: fists on the ground in front at rest, over its head raised. */
const ARM_REST = -0.75
const ARM_RAISED = -2.6
/** Each glyph's size: the chest's biggest, the eyes' smallest. */
const GLYPH_SCALE: Record<string, number> = { 'chest-l': 1, 'chest-r': 1, 'eye-l': 0.62, 'eye-r': 0.62, heart: 0.24 }
/** Its heart's glyph on its brow once it has reared up (a miss, #1419): the brow glyph's size it had before. */
const HEART_REARED_SCALE = 0.78 / GLYPH_SCALE.heart
const HEART = 'heart'
/** How fast the throat's darkness follows its head down and away, s. */
const THROAT_DARK_TAU = 0.25
/** The throat shakes round the car riding through it. */
const THROAT_RUMBLE_EVERY_S = 0.5
const THROAT_RUMBLE = [0.1, 400] as const
const TURN_TAU = 0.8
const RISE_TRAUMA = [0.45, 900] as const
const SLAM_TRAUMA = [0.3, 350] as const
const RUBBLE_TRAUMA = [0.22, 260] as const
const BREAK_TRAUMA = [0.7, 1200] as const
/** The tell: dust raining over where it will wake, and the ground rumbling. */
const TELL_DUST_EVERY_S = 0.3
const TELL_RUMBLE_EVERY_S = 0.6
const TELL_RUMBLE = [0.12, 500] as const
const EXIT_SECONDS = GUARDIAN_DEFEAT.breakS + GUARDIAN_DEFEAT.sinkS + 0.4

const _cam = new THREE.Vector3()
const _p = new THREE.Vector3()
const _from = new THREE.Vector3()

function burst(at: THREE.Vector3, style = GUARDIAN_DUST_DEATH_STYLE, trauma?: readonly [number, number]) {
  getExplosionPool()?.explode(at, style)
  if (trauma) eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
}

const RUBBLE: BossProjectileKind = {
  flight: GUARDIAN_RUBBLE_FLIGHT,
  score: GUARDIAN_RUBBLE.score,
  radius: GUARDIAN_RUBBLE.radius,
  deathStyle: RUBBLE_DEATH_STYLE,
  spin: { x: 2, xPerSlot: 1, y: 1.5, yPerSlot: 0.4 },
  passTrauma: RUBBLE_TRAUMA,
}

/**
 * Jungle Ruins finale (#1180): a carved stone colossus tears out of a buried temple dead ahead of the finale's straight
 * (`GUARDIAN_SITE`) and leans over the track. Shoot its gold glyphs, chest then eyes, each open only between its slams; the
 * rubble each slam hurls is a bonus kill. Swallowed (#1419): with its eyes broken it drops its head across the rails at the
 * straight's end (`guardianThroat.ts`) and the car rides into its mouth, its heart glowing in the back of its throat. Beaten
 * there, it cracks round the car, wrenches its head back off the rails and topples back into the ground (#2004); missed, it
 * sinks away and rears up at its site, its heart on its brow. Beaten standing, it crumbles into the ground. A cloud of dust
 * rolls out over the ride either way, and the run ends on its fall (`endsRun`).
 */
export default function TempleGuardian(props: BossProps) {
  const { id, groundFn, active, track } = props
  const camera = useThree((s) => s.camera)
  const armRefs = useRef<(THREE.Group | null)[]>([null, null])
  const fistRefs = useRef<(THREE.Group | null)[]>([null, null])
  const jawRef = useRef<THREE.Group>(null)
  const heartKey = `boss:${id}:heart`
  const mouthRef = useRef<THREE.Mesh>(null)
  const throatRef = useRef<THREE.Mesh>(null)
  const rubble = useBossProjectiles(id, RUBBLE)
  const throat = useMemo(() => guardianThroat(track), [track])
  // Its throat's dark section stays lit unless it is down across the rails (`DARK_GATE`): lit again when it goes.
  useEffect(() => () => {
    DARK_GATE.value = 0
  }, [])

  const sim = useMemo(
    () => ({
      ground: 0,
      placed: false,
      yaw: 0,
      lean: 0,
      throws: 0,
      tell: 0,
      nextDust: 0,
      nextRumble: 0,
      broke: false,
      dusted: false,
      stance: 'stand' as GuardianStance,
      stanceAt: 0,
      /** Whether it was posed head down when it was beaten: it breaks round the car. */
      downAtDefeat: false,
      throatRumble: 0,
    }),
    [],
  )

  // The tell: dust raining over the site and the ground rumbling.
  const tell = useCallback(
    (dt: number) => {
      sim.tell += dt
      const ground = groundFn(GUARDIAN_SITE.x, GUARDIAN_SITE.z)
      if (sim.tell >= sim.nextDust) {
        const k = Math.round(sim.nextDust / TELL_DUST_EVERY_S)
        sim.nextDust += TELL_DUST_EVERY_S
        _p.set(GUARDIAN_SITE.x + Math.sin(k * 2.4) * 320, ground + 520 + Math.cos(k * 1.7) * 120, GUARDIAN_SITE.z + Math.cos(k * 2.4) * 200)
        burst(_p)
      }
      if (sim.tell >= sim.nextRumble) {
        sim.nextRumble += TELL_RUMBLE_EVERY_S
        eventBus.emit(CAMERA_TRAUMA_EVENT, TELL_RUMBLE[0], TELL_RUMBLE[1])
      }
    },
    [sim, groundFn],
  )

  const move = useCallback(
    ({ root, parts, state, dt, age, sinceDefeat, retract }: BossFrame) => {
      const fighting = sinceDefeat < 0
      camera.getWorldPosition(_cam)
      const { x, z } = GUARDIAN_SITE
      if (!sim.placed) sim.ground = groundFn(x, z)

      // Swallowed (#1419): its stance against where the car is on its way to the throat. On a track without one it fights
      // standing to the end, its heart on its brow.
      if (!throat && sim.stance === 'stand') sim.stance = 'reared'
      const rideS = throat ? distanceAtT(track, rideProgress()) : 0
      if (throat && fighting) {
        const next = nextStance(sim.stance, age - sim.stanceAt, currentPhase(state), rideS, throat.mouthS, throat.heartS)
        if (next !== sim.stance) {
          sim.stance = next
          sim.stanceAt = age
          if (next === 'dive' || next === 'rear') eventBus.emit(CAMERA_TRAUMA_EVENT, RISE_TRAUMA[0], RISE_TRAUMA[1])
        }
      }
      const since = age - sim.stanceAt
      const stance = sim.stance
      // Posed head down across the rails: from halfway through a dive until halfway through a rear.
      const down = throat !== null && (stance === 'lowered' || stance === 'dive' ? stanceSwapped(stance, since) : stance === 'rear' && !stanceSwapped(stance, since))
      const standing = stance === 'stand' || stance === 'reared'
      if (fighting) sim.downAtDefeat = down

      // Its glyphs shut through each slam while it stands, its chest buried while its head is down; its heart unborn until
      // its eyes break, then shut through the dive and the rear, open only while its head lies across the rails.
      const shut = fighting && (standing ? guardianShut(age) : stance !== 'lowered')
      for (let i = 0; i < WEAK_POINTS.length; i++) {
        const wp = WEAK_POINTS[i].id
        const buried = stance === 'lowered' && wp.startsWith('chest')
        const unborn = wp === HEART && stance === 'stand'
        retract(wp, shut || buried || unborn)
      }
      // Hit as drawn: small in its throat, the old brow glyph's size on its brow (a target registered at the spec's throat size).
      const radius = heartRadius(stance, down)
      for (const target of getCollisionTargets()) if (target.id === heartKey) target.radiusSq = radius * radius
      const heart = parts.get(HEART)
      if (heart && heartOnBrow(stance, down)) {
        heart.position.set(B.brow[0], B.brow[1], B.brow[2])
        heart.scale.setScalar(HEART_REARED_SCALE)
      }

      const raise = fighting && standing ? slamRaise(age) : 0
      const target = Math.atan2(_cam.x - x, _cam.z - z)
      sim.yaw = sim.placed && !(stance === 'rear' && since < GUARDIAN_DIVE.sinkS + dt)
        ? sim.yaw + Math.atan2(Math.sin(target - sim.yaw), Math.cos(target - sim.yaw)) * (1 - Math.exp(-dt / TURN_TAU))
        : target
      sim.lean += ((fighting && standing ? leanTarget(age, raise) : 0) - sim.lean) * (1 - Math.exp(-dt / GUARDIAN_LEAN.tau))
      root.scale.setScalar(GUARDIAN_SCALE)
      root.rotation.order = 'YXZ'
      const lift = riseOffset(age) + stanceOffset(stance, since)
      if (down && throat) {
        // Beaten head down, it pulls its head back off the rails from round the car before it topples and sinks (#2004).
        const { pose, along } = throat
        const back = throatRecoil(sinceDefeat)
        const fall = throatFall(sinceDefeat)
        root.rotation.y = pose.yaw
        root.rotation.x = pose.pitch - GUARDIAN_THROAT_DEFEAT.tilt * fall
        root.position.set(pose.x + along[0] * back, pose.y + along[1] * back + lift - GUARDIAN_THROAT_DEFEAT.sinkDepth * fall, pose.z + along[2] * back)
      } else {
        root.rotation.y = sim.yaw
        root.rotation.x = sim.lean + crumbleTilt(sinceDefeat)
        root.position.set(x, sim.ground + lift + crumbleSink(sinceDefeat), z)
      }
      if (mouthRef.current) mouthRef.current.visible = !down
      // Its throat stays whole as it pulls back and falls: hidden, the head would be hollow round the rails.
      if (throatRef.current) throatRef.current.visible = down
      // The throat's dark section (`jungleTrack.ts`) only while its head lies across the rails, whole: not where it stands
      // on (eyes unbroken or broken late), sank away (a miss) or crumbled ahead of the car (its heart shot from down the straight).
      DARK_GATE.value = sim.broke ? 0 : DARK_GATE.value + ((down ? 1 : 0) - DARK_GATE.value) * (1 - Math.exp(-dt / THROAT_DARK_TAU))
      if (!sim.placed) {
        sim.placed = true
        burst(_p.set(x, sim.ground + 80, z), GUARDIAN_BREAK_DEATH_STYLE, RISE_TRAUMA)
      }

      const jaw = jawRef.current
      if (jaw) {
        jaw.position.y = GUARDIAN_JAW_AT[1] - (down ? GUARDIAN_DIVE.jawDrop : 0)
        jaw.rotation.x = down ? GUARDIAN_DIVE.jawOpen : fighting ? jawAngle(age) : 0.1
      }
      for (let i = 0; i < 2; i++) {
        const arm = armRefs.current[i]
        if (!arm) continue
        arm.rotation.x = ARM_REST + raise * (ARM_RAISED - ARM_REST)
        arm.rotation.z = SIDES[i] * (0.12 + 0.1 * Math.max(0, raise))
      }

      // A slam's impact: the ground jolts, dust bursts off its fists and each fist hurls a block at the rider.
      if (fighting && standing && slamImpactBetween(age - dt, age)) {
        eventBus.emit(CAMERA_TRAUMA_EVENT, SLAM_TRAUMA[0], SLAM_TRAUMA[1])
        for (let i = 0; i < 2; i++) {
          const fist = fistRefs.current[i]
          if (!fist) continue
          burst(fist.getWorldPosition(_p))
          if (sim.throws < GUARDIAN_RUBBLE.max && rubble.launch(fist, SIDES[i])) sim.throws++
        }
      }
      // Its throat shaking round the car.
      if (fighting && stance === 'lowered' && throat && rideS >= throat.mouthS && age >= sim.throatRumble) {
        sim.throatRumble = age + THROAT_RUMBLE_EVERY_S
        eventBus.emit(CAMERA_TRAUMA_EVENT, THROAT_RUMBLE[0], THROAT_RUMBLE[1])
      }

      rubble.step(dt, camera)

      // Defeat: it cracks into blocks and moss (head down, once it has pulled its head back off the rails), then the dust of
      // its fall rolls out (over the ride, or behind its head where it fell from the rails).
      if (!fighting && !sim.broke && sinceDefeat >= (sim.downAtDefeat ? GUARDIAN_THROAT_DEFEAT.recoilS : GUARDIAN_DEFEAT.breakS)) {
        sim.broke = true
        const points = sim.downAtDefeat ? GUARDIAN_THROAT_BREAK_POINTS : GUARDIAN_BREAK_POINTS
        for (const p of points) burst(_p.set(p[0], p[1], p[2]).applyMatrix4(root.matrixWorld), GUARDIAN_BREAK_DEATH_STYLE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, BREAK_TRAUMA[0], BREAK_TRAUMA[1])
      }
      if (!fighting && !sim.dusted && sinceDefeat >= GUARDIAN_DEFEAT.dustS) {
        sim.dusted = true
        if (sim.downAtDefeat) _from.set(B.head[0], B.head[1], B.head[2]).applyMatrix4(root.matrixWorld)
        else _from.set(x, sim.ground + 200, z)
        for (const f of sim.downAtDefeat ? GUARDIAN_THROAT_DUST_ALONG : GUARDIAN_DUST_ALONG) burst(_p.copy(_from).lerp(_cam, f), GUARDIAN_DUST_CLOUD_DEATH_STYLE)
      }
    },
    [camera, groundFn, heartKey, sim, rubble, throat, track],
  )

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    const s = GLYPH_SCALE[w.id] ?? 1
    return exposed
      ? <mesh geometry={GUARDIAN_GLYPH_OPEN_GEO} material={GUARDIAN_GLYPH_MAT} scale={s} />
      : <mesh geometry={GUARDIAN_GLYPH_SHUT_GEO} material={GUARDIAN_STONE_MAT} scale={s} />
  }, [])

  const body = (
    <>
      <mesh geometry={GUARDIAN_BODY_GEO} material={GUARDIAN_STONE_MAT} />
      <mesh ref={mouthRef} geometry={GUARDIAN_MOUTH_GEO} material={GUARDIAN_STONE_MAT} />
      <mesh ref={throatRef} geometry={GUARDIAN_THROAT_GEO} material={GUARDIAN_THROAT_MAT} visible={false} />
      <group ref={jawRef} position={GUARDIAN_JAW_AT}>
        <mesh geometry={GUARDIAN_JAW_GEO} material={GUARDIAN_STONE_MAT} />
      </group>
      {SIDES.map((side, i) => (
        <group key={`arm-${side}`} ref={(g) => { armRefs.current[i] = g }} position={[side * B.shoulder[0], B.shoulder[1], B.shoulder[2]]}>
          <mesh geometry={GUARDIAN_ARM_GEO} material={GUARDIAN_STONE_MAT} />
          {/* Its fist, where the rubble leaves from. */}
          <group ref={(g) => { fistRefs.current[i] = g }} position={[0, -B.armLength - 50, 60]} />
        </group>
      ))}
    </>
  )

  return (
    <BossBase
      {...props}
      spec={TEMPLE_GUARDIAN}
      move={move}
      tell={tell}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={EXIT_SECONDS}
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
      deathStyle={GUARDIAN_PART_DEATH_STYLE}
    >
      <instancedMesh ref={rubble.ref} args={[GUARDIAN_RUBBLE_GEO, GUARDIAN_STONE_MAT, GUARDIAN_RUBBLE_FLIGHT.pool]} visible={active} frustumCulled={false} count={0} />
    </BossBase>
  )
}
