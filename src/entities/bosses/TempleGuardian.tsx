import { getCollisionTargets } from '@/combat/CollisionManager'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_DEFEAT_DEATH_STYLE, GUARDIAN_BREAK_DEATH_STYLE, GUARDIAN_DUST_CLOUD_DEATH_STYLE } from '@/effects/deathStyles'
import { GUARDIAN_DUST_DEATH_STYLE, GUARDIAN_PART_DEATH_STYLE, RUBBLE_DEATH_STYLE } from '@/effects/worldDeathStyles/jungle'
import { GUARDIAN_BANKS, GUARDIAN_SITE } from '@/levels/environments/biomes/jungle/config'
import { distanceAtT } from '@/track/arcLength.hot'
import { isNarrow } from '@/track/cameraFov.hot'
import { DARK_GATE } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import type { WeakPointSpec } from './bossModel'
import { GUARDIAN_BODY } from './bossBodies'
import { clamp01, smooth } from './bossCycle.hot'
import { useBossProjectiles, type BossProjectileKind } from './bossProjectiles'
import { GUARDIAN_RUBBLE, TEMPLE_GUARDIAN } from './bossSpecs'
import {
  GUARDIAN_ARM_GEO, GUARDIAN_BODY_GEO, GUARDIAN_GLYPH_MAT, GUARDIAN_GLYPH_OPEN_GEO, GUARDIAN_GLYPH_SHUT_GEO, GUARDIAN_JAW_AT,
  GUARDIAN_JAW_GEO, GUARDIAN_MOUTH_GEO, GUARDIAN_RUBBLE_GEO, GUARDIAN_STONE_MAT, GUARDIAN_THROAT_GEO, GUARDIAN_THROAT_MAT,
} from './guardianAssets'
import {
  GUARDIAN_BREAK_POINTS, GUARDIAN_DEFEAT, GUARDIAN_DIVE, GUARDIAN_DUST_ALONG, GUARDIAN_LEAN, GUARDIAN_RUBBLE_FLIGHT, GUARDIAN_SCALE,
  GUARDIAN_SLAM, GUARDIAN_STANCES, GUARDIAN_WADE,
  GUARDIAN_THROAT_BREAK_POINTS, GUARDIAN_THROAT_DEFEAT, GUARDIAN_THROAT_DUST_ALONG, HEART_AT, bankX, bankZ, crumbleSink, crumbleTilt, footfallBetween, guardianShut, heartOnBrow,
  heartRadius, jawAngle, leanTarget, nextStance, rearOffset, rearSwapped, riseOffset,
  slamClock, slamMomentBetween, slamRaise, throatFall, throatRecoil, type GuardianStance,
} from './guardianMotion.hot'
import { JUNGLE_GUARDIAN_THROAT as throat } from '@/levels/environments/biomes/jungle/jungleLevel'

const B = GUARDIAN_BODY
const SIDES = [1, -1] as const
const WEAK_POINTS = TEMPLE_GUARDIAN.weakPoints
/** Its arms' swing about the shoulder: fists on the ground in front at rest, over its head raised. */
const ARM_REST = -0.75
const ARM_RAISED = -2.6
/** Each glyph's size: the chest's biggest, the eyes' smallest. */
const GLYPH_SCALE = { chest: 1, eye: 0.62, heart: 0.24 }
/** Its heart's glyph on its brow once it has reared up (a miss, #1419): the brow glyph's size it had before. */
const HEART_REARED_SCALE = 0.78 / GLYPH_SCALE.heart
const HEART = 'heart'
/** How fast the throat's darkness follows its head down and away, s. */
const THROAT_DARK_TAU = 0.25
/** The throat shakes round the car riding through it. */
const THROAT_RUMBLE_EVERY_S = 0.5
const THROAT_RUMBLE = [0.1, 400] as const
const TURN_TAU = 0.4
/** How fast it sinks to its eyes' height once its chest breaks. */
const SINK_TAU = 0.35
const RISE_TRAUMA = [0.45, 900] as const
const SLAM_TRAUMA = [0.3, 350] as const
const RUBBLE_TRAUMA = [0.22, 260] as const
const BREAK_TRAUMA = [0.7, 1200] as const
/** The tell: dust raining over where it will wake, and the ground rumbling every other time. */
const TELL_DUST_EVERY_S = 0.3
const TELL_RUMBLE = [0.12, 500] as const
/** An upright phone's rubble flies low and close by, inside its narrow frame. */
const NARROW_RUBBLE = { ...GUARDIAN_RUBBLE_FLIGHT, flightS: 3, arc: 120, side: 70 }
const SHED_EVERY_S = 0.7
const EXIT_SECONDS = GUARDIAN_DEFEAT.breakS + GUARDIAN_DEFEAT.sinkS + 0.4

const _cam = new THREE.Vector3()
const _p = new THREE.Vector3()
const _from = new THREE.Vector3()

const shake = (trauma: readonly [number, number]) => eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])

function burst(at: THREE.Vector3, style = GUARDIAN_DUST_DEATH_STYLE, trauma?: readonly [number, number]) {
  getExplosionPool()?.explode(at, style)
  if (trauma) shake(trauma)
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
 * Jungle Ruins finale (#1180): a carved stone colossus tears out of a buried temple beside the end of the finale's straight
 * (`GUARDIAN_BANKS`) and leans over the track. Shoot its gold glyphs, chest then eyes, each open except through its slams; the
 * rubble each slam and stride hurls is a bonus kill. It wades over the rails from bank to bank as its glyphs break (#2507).
 * Swallowed (#1419): with its eyes broken it lunges and drops its head across the rails at the straight's end (`guardianThroat.ts`) and
 * the car rides into its mouth, its heart glowing in the back of its throat. Beaten there, it cracks round the car, wrenches
 * its head back off the rails and topples back into the ground (#2004); missed, it sinks away and rears up at its site, its
 * heart on its brow. Beaten standing, it crumbles into the ground. A cloud of dust rolls out over the ride either way, and
 * the run ends on its fall (`endsRun`).
 */
export default function TempleGuardian(props: BossProps) {
  const { id, groundFn, active, track } = props
  const camera = useThree((s) => s.camera)
  const armRefs = useRef<(THREE.Group | null)[]>([null, null])
  const fistRefs = useRef<(THREE.Group | null)[]>([null, null])
  const jawRef = useRef<THREE.Group>(null)
  const mouthRef = useRef<THREE.Mesh>(null)
  const throatRef = useRef<THREE.Mesh>(null)
  const rubble = useBossProjectiles(id, RUBBLE)
  // Its throat's dark section stays lit unless it is down across the rails (`DARK_GATE`): lit again when it goes.
  useEffect(() => () => {
    DARK_GATE.value = 0
  }, [])

  // The tell: dust raining over the site and the ground rumbling.
  const tell = useMemo(() => {
    let age = 0
    let k = 0
    const { first } = GUARDIAN_BANKS
    const tellZ = bankZ(first, throat.pose.z, isNarrow(camera))
    return (dt: number) => {
      age += dt
      const ground = groundFn(first.x, tellZ)
      if (age >= k * TELL_DUST_EVERY_S) {
        if (k % 2 === 0) shake(TELL_RUMBLE)
        _p.set(first.x + Math.cos(k * 2.4) * 200, ground + 520 + Math.cos(k * 1.7) * 120, tellZ + Math.sin(k * 2.4) * 320)
        burst(_p)
        k++
      }
    }
  }, [camera, groundFn])

  const move = useMemo(() => {
    const heartTarget = `boss:${id}:${HEART}`
    let placed = false
    let yaw = 0
    let lean = 0
    let throws = 0
    let broke = false
    let dusted = false
    let stance: GuardianStance = 'first'
    let stanceAt = 0
    /** Where it stands, and where it set off from in this stance: its base, on the ground or sunk below it. */
    const at = new THREE.Vector3()
    const from = new THREE.Vector3()
    /** Whether its head has lain across the rails. */
    let laid = false
    let nextShake = 0
    let hurled = 0
    /** A block hurled at the rider, off one arm then the other (or off `off`), dust bursting where it breaks loose. */
    const hurl = (off?: THREE.Object3D | null) => {
      const i = hurled++ % 2
      const source = off ?? fistRefs.current[i]
      if (!source) return
      burst(source.getWorldPosition(_p))
      if (throws < GUARDIAN_RUBBLE.max && rubble.launch(source, SIDES[i], isNarrow(camera) ? NARROW_RUBBLE : undefined)) throws++
    }
    const footfall = () => {
      shake(SLAM_TRAUMA)
      hurl()
    }
    return ({ root, parts, state, dt, age, sinceDefeat, retract }: BossFrame) => {
      const fighting = sinceDefeat < 0
      const narrow = isNarrow(camera)
      camera.getWorldPosition(_cam)
      const ground = groundFn(GUARDIAN_BANKS.first.x, throat.pose.z)
      if (!placed) at.set(bankX(GUARDIAN_BANKS.first, _cam.x), ground, bankZ(GUARDIAN_BANKS.first, throat.pose.z, narrow))
      let broken = 0
      for (let i = 0; i < HEART_AT; i++) if (state.hp[i] <= 0) broken++

      // Swallowed (#1419): its stance against where the car is on its way to the throat (level 8's, baked by the ride's generator).
      const rideS = distanceAtT(track, rideProgress())
      if (fighting) {
        const next = nextStance(stance, age - stanceAt, broken, rideS, throat.heartS)
        if (next !== stance) {
          stance = next
          stanceAt = age
          from.copy(at)
          // Off the wade's last stride.
          if (next === 'second' || next === 'near') footfall()
          else shake(RISE_TRAUMA)
          if (next === 'dive') hurl(jawRef.current)
          // Its jaw hits the rails: the ground round it bursts.
          if (next === 'lowered') {
            hurl()
            hurl()
          }
        }
      }
      const since = age - stanceAt
      const wading = fighting && (stance === 'wade' || stance === 'return')
      const place = GUARDIAN_STANCES[stance].place
      /** 0 to 1 through its lunge, and 1 while it lies there. */
      const lunge = stance === 'dive' ? clamp01(since / GUARDIAN_DIVE.lungeS) : stance === 'lowered' ? 1 : 0
      if (stance === 'lowered') laid = true
      const swapped = rearSwapped(stance, since)
      // Posed head down across the rails: from halfway through its lunge until halfway through a rear from there. Beaten there
      // it stays so (its stance stops with the fight): it breaks round the car.
      const down = lunge >= 0.5 || (stance === 'rear' && !swapped && laid)
      const bank = place !== 'throat' && place !== 'site' && GUARDIAN_BANKS[place]
      const standing = bank || stance === 'reared'

      // Its glyphs shut through each slam while it stands; its heart shut through the lunge and the rear.
      const clock = slamClock(stance, since)
      const shut = fighting && (standing ? !wading && guardianShut(clock) : stance !== 'lowered')
      for (let i = 0; i < WEAK_POINTS.length; i++) retract(WEAK_POINTS[i].id, shut)
      // Hit as drawn: small in its throat, the old brow glyph's size on its brow (a target registered at the spec's throat size).
      const radius = heartRadius(stance, down)
      for (const target of getCollisionTargets()) if (target.id === heartTarget) target.radiusSq = radius * radius
      const heart = parts.get(HEART)
      if (heart && heartOnBrow(stance, down)) {
        heart.position.fromArray(B.brow)
        heart.scale.setScalar(HEART_REARED_SCALE)
      }

      // Its base: over the rails from bank to bank, onto them in the lunge, at its site after a rear.
      const { pose, along } = throat
      if (place === 'throat') at.lerpVectors(from, _p.set(pose.x, pose.y, pose.z), smooth(lunge))
      else if (bank) {
        const k = wading ? smooth(clamp01(since / GUARDIAN_WADE.seconds)) : 1
        at.x = from.x + (bankX(bank, _cam.x) - from.x) * k
        at.z = from.z + (bankZ(bank, throat.pose.z, narrow) - from.z) * k
        at.y += ((broken < 2 ? ground : bank.y) - at.y) * (1 - Math.exp(-dt / SINK_TAU))
      } else if (swapped) at.set(GUARDIAN_SITE.x, groundFn(GUARDIAN_SITE.x, GUARDIAN_SITE.z), GUARDIAN_SITE.z)

      const raise = fighting && standing && !wading ? slamRaise(clock) : 0
      const target = Math.atan2(_cam.x - at.x, _cam.z - at.z)
      yaw = placed
        ? yaw + Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)) * (1 - Math.exp(-dt / TURN_TAU))
        : target
      lean += ((fighting && standing ? leanTarget(age, raise) : 0) - lean) * (1 - Math.exp(-dt / GUARDIAN_LEAN.tau))
      root.scale.setScalar(GUARDIAN_SCALE)
      root.rotation.order = 'YXZ'
      const lift = riseOffset(age) + rearOffset(stance, since)
      /** Where it is in its stride: 0 with both feet down. */
      const stride = wading ? Math.sin((since / GUARDIAN_WADE.seconds) * GUARDIAN_WADE.strides * Math.PI) : 0
      root.rotation.z = stride * GUARDIAN_WADE.roll
      // Its head goes down over the whole lunge, and stays down until it has sunk out of sight.
      const bow = lunge ? smooth(lunge) : down ? 1 : 0
      root.rotation.y = yaw + Math.atan2(Math.sin(pose.yaw - yaw), Math.cos(pose.yaw - yaw)) * bow
      root.rotation.x = lean + (pose.pitch - lean) * bow
      if (down) {
        const back = throatRecoil(sinceDefeat)
        const fall = throatFall(sinceDefeat)
        root.rotation.x -= GUARDIAN_THROAT_DEFEAT.tilt * fall
        root.position.set(at.x + along[0] * back, at.y + along[1] * back + lift - GUARDIAN_THROAT_DEFEAT.sinkDepth * fall, at.z + along[2] * back)
      } else {
        root.rotation.x += crumbleTilt(sinceDefeat)
        root.position.set(at.x, at.y + lift + crumbleSink(sinceDefeat) + Math.abs(stride) * GUARDIAN_WADE.heave, at.z)
      }
      root.position.y += Math.sin(lunge * Math.PI) * GUARDIAN_DIVE.heave
      if (mouthRef.current) mouthRef.current.visible = !down
      // Hidden, the head would be hollow round the rails as it falls.
      if (throatRef.current) throatRef.current.visible = down
      // The throat's dark section (`jungleTrack.ts`) only while its head lies across the rails, whole: not where it stands
      // on (eyes unbroken or broken late), sank away (a miss) or crumbled ahead of the car (its heart shot from down the straight).
      DARK_GATE.value = broke ? 0 : DARK_GATE.value + ((down ? 1 : 0) - DARK_GATE.value) * (1 - Math.exp(-dt / THROAT_DARK_TAU))
      if (!placed) {
        placed = true
        burst(_p.set(at.x, at.y + 80, at.z), GUARDIAN_BREAK_DEATH_STYLE, RISE_TRAUMA)
      }

      const jaw = jawRef.current
      if (jaw) {
        jaw.position.y = GUARDIAN_JAW_AT[1] - GUARDIAN_DIVE.jawDrop * bow
        const standingJaw = fighting ? jawAngle(clock) : 0.1
        jaw.rotation.x = standingJaw + (GUARDIAN_DIVE.jawOpen - standingJaw) * bow
      }
      for (let i = 0; i < 2; i++) {
        const arm = armRefs.current[i]
        if (!arm) continue
        arm.rotation.x = ARM_REST + raise * (ARM_RAISED - ARM_REST) + SIDES[i] * stride * GUARDIAN_WADE.swing
        arm.rotation.z = SIDES[i] * (0.12 + 0.1 * raise)
      }

      // A slam tears a block loose with each fist as it goes up and one more as each lands; each stride kicks one up.
      if (fighting && standing && !wading) {
        for (const at of GUARDIAN_SLAM.tearS) if (slamMomentBetween(clock - dt, clock, at)) hurl()
        if (slamMomentBetween(clock - dt, clock, GUARDIAN_SLAM.impactS)) {
          shake(SLAM_TRAUMA)
          hurl()
          hurl()
        }
      }
      if (wading && footfallBetween(since - dt, since)) footfall()
      // Down across the rails, its throat shakes round the car inside. Before that, from its last bank on, its jaw sheds blocks
      // at a phone's rider, who sees nothing else but an eye or its heart.
      if (fighting && (stance === 'near' || stance === 'lowered') && age >= nextShake) {
        const inside = rideS >= throat.mouthS
        nextShake = age + (inside ? THROAT_RUMBLE_EVERY_S : SHED_EVERY_S)
        if (inside) shake(THROAT_RUMBLE)
        else if (narrow) hurl(jawRef.current)
      }

      rubble.step(dt, camera)

      // Defeat: it cracks into blocks and moss, then the dust of its fall rolls out.
      if (!fighting && !broke && sinceDefeat >= (down ? GUARDIAN_THROAT_DEFEAT.recoilS : GUARDIAN_DEFEAT.breakS)) {
        broke = true
        const points = down ? GUARDIAN_THROAT_BREAK_POINTS : GUARDIAN_BREAK_POINTS
        for (const p of points) burst(_p.fromArray(p).applyMatrix4(root.matrixWorld), GUARDIAN_BREAK_DEATH_STYLE)
        shake(BREAK_TRAUMA)
      }
      if (!fighting && !dusted && sinceDefeat >= GUARDIAN_DEFEAT.dustS) {
        dusted = true
        if (down) _from.fromArray(B.head).applyMatrix4(root.matrixWorld)
        else _from.set(at.x, at.y + 200, at.z)
        for (const f of down ? GUARDIAN_THROAT_DUST_ALONG : GUARDIAN_DUST_ALONG) burst(_p.copy(_from).lerp(_cam, f), GUARDIAN_DUST_CLOUD_DEATH_STYLE)
      }
    }
  }, [camera, groundFn, id, rubble, track])

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    const s = GLYPH_SCALE[w.id.split('-')[0] as keyof typeof GLYPH_SCALE]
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
          {/* Inside its forearm, where the rubble breaks off it. */}
          <group ref={(g) => { fistRefs.current[i] = g }} position={[-side * 200, -60, 160]} />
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
