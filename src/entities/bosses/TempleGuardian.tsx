import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { DEATH_STYLES, GUARDIAN_BREAK_DEATH_STYLE, GUARDIAN_DUST_CLOUD_DEATH_STYLE } from '@/effects/deathStyles'
import { encore } from '@/levels/environments/biomes/jungle/encore'
import { GUARDIAN_DUST_DEATH_STYLE, GUARDIAN_PART_DEATH_STYLE, RUBBLE_DEATH_STYLE } from '@/effects/worldDeathStyles/jungle'
import { TEMPLE_SPIDER_GEO } from '@/entities/enemies/jungleEnemyAssets'
import { SCORE_VALUES } from '@/levels/scoring'
import { GUARDIAN_BANKS } from '@/levels/environments/biomes/jungle/config'
import { distanceAtT } from '@/track/arcLength.hot'
import { DUSK } from '@/levels/environments/shared/dusk'
import { isNarrow } from '@/track/cameraFov.hot'
import { damp, smoothingFactor } from '@/track/cameraRig.hot'
import { DARK_GATE } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { shake } from './groundBurst'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import type { WeakPointSpec } from './bossModel'
import { GUARDIAN_BODY } from './bossBodies'
import { approachAngle, clamp01, smooth } from './bossCycle.hot'
import type { LobFlight } from './bossProjectile.hot'
import { useBossProjectiles, type BossProjectileKind } from './bossProjectiles'
import { GUARDIAN_RUBBLE, TEMPLE_GUARDIAN } from './bossSpecs'
import {
  GUARDIAN_ARM_GEO, GUARDIAN_BODY_GEO, GUARDIAN_FALSE_MAT, GUARDIAN_GLOW, GUARDIAN_GLYPH_MAT, GUARDIAN_GLYPH_OPEN_GEO, GUARDIAN_GLYPH_SHUT_GEO, GUARDIAN_LID_GEO, GUARDIAN_JAW_AT,
  GUARDIAN_JAW_GEO, GUARDIAN_MOUTH_GEO, GUARDIAN_RUBBLE_GEO, GUARDIAN_STONE_MAT, GUARDIAN_THROAT_GEO, GUARDIAN_THROAT_MAT,
} from './guardianAssets'
import {
  GUARDIAN_BREAK_POINTS, GUARDIAN_DEFEAT, GUARDIAN_DIVE, GUARDIAN_DUST_ALONG, GUARDIAN_LEAN, GUARDIAN_RUBBLE_FLIGHT, GUARDIAN_SCALE,
  GUARDIAN_HEAD_AT, GUARDIAN_NIGHT, GUARDIAN_SLAM, GUARDIAN_STANCES, GUARDIAN_REAR, GUARDIAN_WADE, GUARDIAN_WIDE_SINK,
  GUARDIAN_THROAT_BREAK_POINTS, GUARDIAN_THROAT_DEFEAT, GUARDIAN_THROAT_DUST_ALONG, HEART_AT, bankX, bankZ, buried, burnsTrue, crumbleSink, crumbleTilt, falseGlow, footfallBetween, footing, guardianShut,
  jawAngle, leanTarget, nextStance, riseOffset,
  slamClock, slamMomentBetween, slamRaise, throatFall, throatRecoil, type GuardianBank, type GuardianStance,
} from './guardianMotion.hot'
import { JUNGLE_GUARDIAN_THROAT as throat } from '@/levels/environments/biomes/jungle/jungleLevel'

const SIDES = [1, -1] as const
const WEAK_POINTS = TEMPLE_GUARDIAN.weakPoints
/** Its arms' swing about the shoulder: fists on the ground in front at rest, over its head raised. */
const ARM_REST = -0.75
/** Its arms held off its sides as it stands, their outline clear of its chest (#3144); in by its head as that lies down. */
const ARM_FLARE = { stand: 0.4, in: 0.28 }
const ARM_RAISED = -2.6
/** Each glyph's size: the chest's biggest, the eyes' smallest. */
const GLYPH_SCALE = { chest: 1, eye: 0.62, heart: 0.24 }
const HEART = 'heart'
/** His upper lip, where his spiders drop from: over the line to his heart, still in an upright phone's frame close by. */
const LIP = [0, 495, 262] as const
/** How fast the throat's darkness follows its head down and away, s. */
const THROAT_DARK_TAU = 0.25
/** The throat shakes round the car riding through it. */
const THROAT_RUMBLE_EVERY_S = 0.5
const THROAT_RUMBLE = [0.1, 400] as const
/** The dusk's light on his stone (#2728): pale bone in it, against the dark ground and trees (#2857). */
const STONE_DAY = new THREE.Color(1, 1, 1)
const STONE_DUSK = new THREE.Color(7, 5.4, 6)
/** Paler still with his head over the rails: his face against his dark jaws, and the loom and the crash two pictures (#3144). */
const STONE_DUSK_DOWN = new THREE.Color(9, 6.4, 7.8)
/** His own pale glow in the dusk, and all through a Night Ride: the light is behind him, his face in its own shade. `down` adds to it head down. */
const STONE_GLOW = { dusk: 0.03, down: 0.17, night: 0.05 }
/** On his second bank, across the rails, the afterglow lights him paler yet, and off it he loses it: his banks are three pictures (#3177). A share of `STONE_DUSK_DOWN`. */
const AFTERGLOW = 1.4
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
/** A temple spider off his lip, down past the rider's shoulder, clear of the line to his heart. */
const SPIDER_FLIGHT = { ...GUARDIAN_RUBBLE_FLIGHT, flightS: 2.4, arc: 0, side: 80, scale: 5 }
/** One down his throat, small enough for it. */
const THROAT_SPIDER = { ...SPIDER_FLIGHT, flightS: 1.4, side: 14, drop: -6, scale: 2 }
/** Seconds between spiders: more on a phone, whose narrow frame holds less else. */
const SHED_EVERY_S = { narrow: 0.95, wide: 1.2 }
const EXIT_SECONDS = GUARDIAN_DEFEAT.breakS + GUARDIAN_DEFEAT.sinkS + 0.4

const _cam = new THREE.Vector3()
const _p = new THREE.Vector3()
const _from = new THREE.Vector3()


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

/** The temple's spiders, shaken off him (#2728). */
const SPIDERS: BossProjectileKind = {
  ...RUBBLE,
  flight: SPIDER_FLIGHT,
  score: SCORE_VALUES.templeSpider,
  radius: 8,
  deathStyle: DEATH_STYLES.templeSpider,
  spin: { x: 0, xPerSlot: 0, y: 1, yPerSlot: 0.4 },
}

/**
 * Jungle Ruins finale (#1180): a carved stone colossus tears out of a buried temple beside the end of the finale's straight
 * (`GUARDIAN_BANKS`) and leans over the track. Shoot its gold glyphs, chest then eyes, each open except through its slams; the
 * rubble each slam and stride hurls is a bonus kill. It wades over the rails from bank to bank as its glyphs break (#2507).
 * From its last bank on the temple's spiders spill off its lip, a kill each (#2728).
 * Swallowed (#1419): with its eyes broken it lunges and drops its head across the rails at the straight's end (`guardianThroat.ts`) and
 * the car rides into its mouth, its heart glowing in the back of its throat. Beaten there, it cracks round the car, wrenches
 * its head back off the rails and topples back into the ground (#2004); missed, or its eyes left unbroken (#3096), it holds its
 * head further back along the rails, then heaves it nearer (#3333), its face ahead of the car to the run's end. Beaten standing, it crumbles into the ground. A cloud of dust rolls out over the ride either way, and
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
  const lipRef = useRef<THREE.Group>(null)
  const rubble = useBossProjectiles(id, RUBBLE)
  const spiders = useBossProjectiles(`${id}-spider`, SPIDERS)
  // Its throat's dark section stays lit unless it is down across the rails (`DARK_GATE`): lit again when it goes.
  useEffect(() => () => {
    DARK_GATE.value = 0
  }, [])

  // The tell: dust raining over the site and the ground rumbling.
  const tell = useMemo(() => {
    let age = 0
    let k = 0
    const tellZ = bankZ(GUARDIAN_BANKS.first, throat.pose.z, isNarrow(camera))
    return (dt: number) => {
      age += dt
      const ground = groundFn(GUARDIAN_BANKS.first.x, tellZ)
      if (age >= k * TELL_DUST_EVERY_S) {
        if (k % 2 === 0) shake(TELL_RUMBLE)
        _p.set(GUARDIAN_BANKS.first.x + Math.cos(k * 2.4) * 200, ground + 520 + Math.cos(k * 1.7) * 120, tellZ + Math.sin(k * 2.4) * 320)
        burst(_p)
        k++
      }
    }
  }, [camera, groundFn])

  const move = useMemo(() => {
    let placed = false
    let yaw = 0
    let lean = 0
    let afterglow = 0
    let throws = 0
    let broke = false
    let dusted = false
    let stance: GuardianStance = 'first'
    let stanceAt = 0
    /** Where it stands, and where it set off from in this stance: its base, on the ground or sunk below it. */
    const at = new THREE.Vector3()
    const from = new THREE.Vector3()
    let nextShake = 0
    let hurled = 0
    let rumbles = 0
    let called = false
    /** How far each fist is reared between slams. */
    const rear = [0, 0]
    /** A block hurled at the rider, off one arm then the other (or off `off`), dust bursting where it breaks loose. */
    const hurl = (off?: THREE.Object3D | null) => {
      const i = hurled++ % 2
      const source = off ?? fistRefs.current[i]
      if (!source) return
      burst(source.getWorldPosition(_p))
      if (throws < GUARDIAN_RUBBLE.max && rubble.launch(source, SIDES[i], isNarrow(camera) ? NARROW_RUBBLE : undefined)) throws++
    }
    /** A spider shaken off his lip, or out from behind his heart (`from`), by each side of the rider in turn. */
    const shed = (from: THREE.Object3D | null | undefined, flight: LobFlight = SPIDER_FLIGHT) => {
      if (from && throws < GUARDIAN_RUBBLE.max && spiders.launch(from, SIDES[hurled++ % 2], flight)) throws++
    }
    const pound = () => {
      shake(SLAM_TRAUMA)
      hurl()
    }
    return ({ root, parts, state, dt, age, sinceDefeat, retract, night }: BossFrame) => {
      const fighting = sinceDefeat < 0
      const narrow = isNarrow(camera)
      camera.getWorldPosition(_cam)
      let broken = 0
      for (let i = 0; i < HEART_AT; i++) if (state.hp[i] <= 0) broken++

      // Swallowed (#1419): its stance against where the car is on its way to the throat (level 8's, baked by the ride's generator).
      const rideS = distanceAtT(track, rideProgress())
      // Its first frame always stands it on its first bank, so every later stance has somewhere to set off from.
      if (fighting && placed) {
        const next = nextStance(stance, age - stanceAt, broken, rideS, throat.heartS)
        if (next !== stance) {
          stance = next
          stanceAt = age
          from.copy(at)
          // Off the wade's last stride.
          if (next === 'second' || next === 'near') pound()
          else shake(RISE_TRAUMA)
          if (next === 'dive' || next === 'surge') hurl(jawRef.current)
          if (next === 'dive') {
            shed(lipRef.current)
            shed(lipRef.current)
          }
          // Its jaw hits the rails: the ground round it bursts.
          if (next === 'lowered') {
            shed(lipRef.current)
            nextShake = age + SHED_EVERY_S.narrow
          }
        }
      }
      const since = age - stanceAt
      const wading = fighting && (stance === 'wade' || stance === 'return')
      const place = GUARDIAN_STANCES[stance].place
      const bank = place in GUARDIAN_BANKS ? GUARDIAN_BANKS[place as GuardianBank] : null
      const { back, up, side } = GUARDIAN_HEAD_AT[place as keyof typeof GUARDIAN_HEAD_AT] ?? GUARDIAN_HEAD_AT.throat
      /** 0 to 1 through its lunge, and 1 while it lies there. */
      const lunge = stance === 'dive' || stance === 'loom' ? clamp01(since / GUARDIAN_DIVE.lungeS) : bank ? 0 : 1
      const bow = smooth(lunge)
      // Beaten there it stays so (its stance stops with the fight): it breaks round the car.
      const down = lunge >= 0.5
      // Under the night's own dark he keeps the day's stone, lit by his glow
      const dusk = night ? 0 : DUSK.value
      afterglow = damp(afterglow, place === 'second' ? AFTERGLOW : 0, 7, dt)
      const pale = Math.max(bow, afterglow)
      GUARDIAN_STONE_MAT.color.lerpColors(STONE_DUSK, STONE_DUSK_DOWN, pale).lerp(STONE_DAY, 1 - dusk)
      GUARDIAN_STONE_MAT.emissiveIntensity = night ? STONE_GLOW.night : (STONE_GLOW.dusk + STONE_GLOW.down * pale) * dusk
      GUARDIAN_GLYPH_MAT.emissiveIntensity = GUARDIAN_GLOW.day + (GUARDIAN_GLOW.dusk - GUARDIAN_GLOW.day) * dusk
      const slamming = fighting && bank && !wading

      // Its glyphs shut as its fists come down, but for its last bank's slam, which it lunges off; its heart shut as the lunge starts.
      const clock = slamClock(stance, since)
      const shut = fighting && (bank ? !wading && stance !== 'near' && guardianShut(clock) : lunge < GUARDIAN_DIVE.heartAt && (stance === 'dive' || broken >= HEART_AT))
      const risen = stance !== 'first' || !buried(clock)
      if (night && fighting && risen && !called) {
        called = true
        eventBus.emit('wave:announce', GUARDIAN_NIGHT.label, 'line')
      }
      // Through his slams too, or the night has less open than the day.
      const dealt = night && fighting && risen
      for (let i = 0; i < WEAK_POINTS.length; i++) {
        const paired = dealt && i < HEART_AT && state.hp[i] > 0 && state.hp[i ^ 1] > 0
        retract(WEAK_POINTS[i].id, paired ? !burnsTrue(i, age) : shut)
      }
      if (night) GUARDIAN_FALSE_MAT.emissiveIntensity = falseGlow(age)
      // Its base: over the rails from bank to bank, onto them in the lunge, and back along them off the car.
      const { pose, along } = throat
      if (bank) {
        const k = wading ? smooth(since / GUARDIAN_WADE.seconds) : 1
        const { y } = at
        at.lerpVectors(from, _p.set(bankX(bank, _cam.x, narrow), 0, bankZ(bank, pose.z, narrow)), k)
        const ground = groundFn(GUARDIAN_BANKS.first.x, pose.z)
        at.y = placed ? damp(y, footing(broken, narrow ? ground : ground - GUARDIAN_WIDE_SINK, bank.y), 1 / SINK_TAU, dt) : ground
      } else {
        _p.set(pose.x + along[0] * back, pose.y + along[1] * back + up, pose.z + along[2] * back + (narrow ? 0 : side))
        at.lerpVectors(from, _p, lunge < 1 ? bow : throatRecoil(since) / GUARDIAN_THROAT_DEFEAT.recoil)
      }

      const raise = slamming ? slamRaise(clock) : 0
      const target = Math.atan2(_cam.x - at.x, _cam.z - at.z) + (bank ? bank.turn : 0)
      yaw = placed
        ? approachAngle(yaw, target, smoothingFactor(dt, 1 / TURN_TAU))
        : target
      lean = damp(lean, fighting && bank ? leanTarget(age, raise) : 0, 1 / GUARDIAN_LEAN.tau, dt)
      root.scale.setScalar(GUARDIAN_SCALE)
      root.rotation.order = 'YXZ'
      const lift = riseOffset(age)
      /** Where it is in its stride: 0 with both feet down. */
      const stride = wading ? Math.sin((since / GUARDIAN_WADE.seconds) * GUARDIAN_WADE.strides * Math.PI) : 0
      root.rotation.z = stride * GUARDIAN_WADE.roll
      root.rotation.y = approachAngle(yaw, pose.yaw, bow)
      root.rotation.x = lean + (pose.pitch - lean) * bow
      if (down) {
        const recoil = back ? 0 : throatRecoil(sinceDefeat)
        const fall = throatFall(sinceDefeat)
        root.rotation.x -= GUARDIAN_THROAT_DEFEAT.tilt * fall
        root.position.set(at.x + along[0] * recoil, at.y + along[1] * recoil + lift - GUARDIAN_THROAT_DEFEAT.sinkDepth * fall, at.z + along[2] * recoil)
      } else {
        root.rotation.x += crumbleTilt(sinceDefeat)
        root.position.set(at.x, at.y + lift + crumbleSink(sinceDefeat) + Math.abs(stride) * GUARDIAN_WADE.heave, at.z)
      }
      root.position.y += Math.sin(lunge * Math.PI) * GUARDIAN_DIVE.heave
      if (mouthRef.current) mouthRef.current.visible = !down
      // Hidden, the head would be hollow round the rails as it falls.
      if (throatRef.current) throatRef.current.visible = down
      // The throat's dark section (`jungleTrack.ts`) only while its head lies across the rails, whole: not where it stands
      // on, further back (a miss, its eyes unbroken) or crumbled ahead of the car (its heart shot from down the straight).
      DARK_GATE.value = broke ? 0 : damp(DARK_GATE.value, down && place === 'throat' ? 1 : 0, 1 / THROAT_DARK_TAU, dt)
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
      const railArm = bank && bankZ(bank, 0, narrow) < 0 ? 1 : 0
      for (let i = 0; i < 2; i++) {
        const arm = armRefs.current[i]
        if (!arm) continue
        const reared = slamming && !shut && i === railArm ? GUARDIAN_REAR.raise : 0
        rear[i] = damp(rear[i], reared, 1 / GUARDIAN_REAR.tau, dt)
        const lifted = raise + rear[i] * (1 - raise)
        arm.rotation.x = ARM_REST + lifted * (ARM_RAISED - ARM_REST) + SIDES[i] * stride * GUARDIAN_WADE.swing
        arm.rotation.z = SIDES[i] * (ARM_FLARE.stand - ARM_FLARE.in * bow + 0.1 * raise)
      }

      // A slam tears a block loose with each fist as it goes up and one more as each lands; each stride kicks one up.
      if (slamming) {
        for (const at of GUARDIAN_SLAM.tearS) if (slamMomentBetween(clock - dt, clock, at)) hurl()
        if (slamMomentBetween(clock - dt, clock, GUARDIAN_SLAM.impactS)) {
          pound()
          hurl()
        }
      }
      if (wading && footfallBetween(since - dt, since)) pound()
      // From its last bank on, with one eye or its heart left to shoot, it sheds spiders (#2728); its throat shakes round the car inside.
      if (fighting && (stance === 'near' || lunge === 1) && age >= nextShake) {
        const inside = stance === 'lowered' && rideS >= throat.mouthS
        nextShake = age + (inside ? THROAT_RUMBLE_EVERY_S : SHED_EVERY_S[narrow ? 'narrow' : 'wide'])
        if (inside) {
          shake(THROAT_RUMBLE)
          if (rumbles++ % 2) shed(parts.get(HEART), THROAT_SPIDER)
        } else shed(lipRef.current)
      }

      rubble.step(dt, camera)
      spiders.step(dt, camera)

      // Defeat: it cracks into blocks and moss, then the dust of its fall rolls out.
      if (!broke && sinceDefeat >= (down ? GUARDIAN_THROAT_DEFEAT.recoilS : GUARDIAN_DEFEAT.breakS)) {
        broke = true
        const points = down ? GUARDIAN_THROAT_BREAK_POINTS : GUARDIAN_BREAK_POINTS
        for (const p of points) burst(_p.fromArray(p).applyMatrix4(root.matrixWorld), GUARDIAN_BREAK_DEATH_STYLE)
        shake(BREAK_TRAUMA)
      }
      if (!dusted && sinceDefeat >= GUARDIAN_DEFEAT.dustS) {
        dusted = true
        if (down) _from.fromArray(GUARDIAN_BODY.head).applyMatrix4(root.matrixWorld)
        else _from.set(at.x, at.y + 200, at.z)
        for (const f of down ? GUARDIAN_THROAT_DUST_ALONG : GUARDIAN_DUST_ALONG) burst(_p.copy(_from).lerp(_cam, f), GUARDIAN_DUST_CLOUD_DEATH_STYLE)
      }
    }
  }, [camera, groundFn, id, rubble, spiders, track])

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean, night?: 'open' | 'shut') => {
    const s = GLYPH_SCALE[w.id.split('-')[0] as keyof typeof GLYPH_SCALE]
    if (night === 'shut' && w.id !== HEART) return <mesh geometry={GUARDIAN_GLYPH_OPEN_GEO} material={GUARDIAN_FALSE_MAT} scale={s} />
    const shut = w.id === 'eye-l' ? GUARDIAN_LID_GEO[0] : w.id === 'eye-r' ? GUARDIAN_LID_GEO[1] : GUARDIAN_GLYPH_SHUT_GEO
    return <mesh geometry={exposed ? GUARDIAN_GLYPH_OPEN_GEO : shut} material={exposed ? GUARDIAN_GLYPH_MAT : GUARDIAN_STONE_MAT} scale={s} />
  }, [])

  const body = (
    <>
      <mesh geometry={GUARDIAN_BODY_GEO} material={GUARDIAN_STONE_MAT} />
      <mesh ref={mouthRef} geometry={GUARDIAN_MOUTH_GEO} material={GUARDIAN_THROAT_MAT} />
      <mesh ref={throatRef} geometry={GUARDIAN_THROAT_GEO} material={GUARDIAN_THROAT_MAT} visible={false} />
      <group ref={lipRef} position={LIP} />
      <group ref={jawRef} position={GUARDIAN_JAW_AT}>
        <mesh geometry={GUARDIAN_JAW_GEO} material={GUARDIAN_STONE_MAT} />
      </group>
      {SIDES.map((side, i) => (
        <group key={`arm-${side}`} ref={(g) => { armRefs.current[i] = g }} position={[side * GUARDIAN_BODY.shoulder[0], GUARDIAN_BODY.shoulder[1], GUARDIAN_BODY.shoulder[2]]}>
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
      defeatBurst={encore.burst}
      fallScale={2.5}
      deathStyle={GUARDIAN_PART_DEATH_STYLE}
    >
      <instancedMesh ref={rubble.ref} args={[GUARDIAN_RUBBLE_GEO, GUARDIAN_STONE_MAT, GUARDIAN_RUBBLE_FLIGHT.pool]} visible={active} frustumCulled={false} count={0} />
      <instancedMesh ref={spiders.ref} args={[TEMPLE_SPIDER_GEO, GUARDIAN_STONE_MAT, GUARDIAN_RUBBLE_FLIGHT.pool]} visible={active} frustumCulled={false} count={0} />
    </BossBase>
  )
}
