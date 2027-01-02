import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { placeSound, sfx } from '@/audio/sfx'
import { useFbmOctaves } from '@/canvas/useRenderBudget'
import { hazardHit } from '@/combat/hazardHits'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { encore } from '@/levels/environments/biomes/volcanic/encore'
import {
  LAVA_BOMB_AIRBURST_DEATH_STYLE, LAVA_BURST_DEATH_STYLE, TITAN_BREAK_DEATH_STYLE, TITAN_HIT_DEATH_STYLE, TITAN_OPEN_DEATH_STYLE, TITAN_PART_DEATH_STYLE,
} from '@/effects/worldDeathStyles/volcanic'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { LAKE_GAIN, OVERFLOW } from '@/levels/environments/biomes/volcanic/overflow'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { createLavaMaterial } from '@/levels/environments/LavaShader'
import { VOLCANO, VOLCANO_SITE } from '@/levels/environments/volcanoGeometry'
import type { WaveRelease } from '@/entities/spawning/waveRelease'
import { shake } from './groundBurst'
import BossBase, { type BossFrame, type BossHitEvent, type BossProps } from './BossBase'
import { currentPhase, hpFraction, weakPointHp, type BossState, type WeakPointSpec } from './bossModel'
import { MAGMA_TITAN } from './bossSpecs'
import {
  TITAN_ARM_GEO, TITAN_BODY_GEO, TITAN_CRACK_UNIFORMS, TITAN_CROWN_GEO, TITAN_HEAD_GEO, TITAN_HEART_OPEN_GEO,
  TITAN_HEART_SHUT_GEO, TITAN_LEG_GEO, TITAN_OBSIDIAN_MAT, TITAN_OPEN_MAT, TITAN_OPEN_PAINT, TITAN_SHUT_MAT, TITAN_VENT_GEO,
} from './titanAssets'
import { firstSlot, pickPerch, type Perch, type PerchConfig, type PerchInput } from './scorpionMotion.hot'
import { flatForward } from './bossAim.hot'
import { approachAngle, smooth, windowAmount } from './bossCycle.hot'
import {
  BEAT_WINDOW, LAKE_HEAT, TITAN_BREAK_POINTS, TITAN_DEFEAT, TITAN_HEAVE, TITAN_NEAR_PERCH, TITAN_PERCH, TITAN_PHONE_FIRST_PERCH, TITAN_PHONE_PERCH, TITAN_PHONE_PLUNGE, TITAN_PHONE_STRIDE, TITAN_PLUNGE, TITAN_RISE, TITAN_THROWS, TITAN_WADE, crackGlow, defeatHeat, defeatSink, openPulse,
  poundAmount, poundBetween, riseOffset, strideAngle, titanShut, wadeStep, type Point2,
} from './titanMotion.hot'
import { SURGE, SURGE_NIGHT, crownCrusted, crownHeat, crustedGap, followLook, rideDepth, startSurge, surgeCrest, surgeSide, surgeDue, surgeHeat, surgeStep, type Surge } from './titanSurge.hot'
import { createSurgeGeometry, shapeSurge } from './titanSurgeMesh'
import { TITAN_BODY } from './bossBodies'

const B = TITAN_BODY
const SIDES = [1, -1] as const
const WEAK_POINTS = MAGMA_TITAN.weakPoints
const CROWN_HP = WEAK_POINTS.find((w) => w.id === 'crown')!.hp
/** A shut vent sinks into its shoulder. */
const SHUT_SCALE: [number, number, number] = [0.8, 0.35, 0.8]
const HIP: [number, number, number] = [170, 420, 0]
const TURN_TAU = 0.6
const GLOW_TAU = 0.25
const RISE_TRAUMA = [0.5, 700] as const
const POUND_TRAUMA = [0.18, 220] as const
const BREAK_TRAUMA = [0.8, 1100] as const
const CATCH_TRAUMA = [0.75, 900] as const
const CATCH_BURST_AHEAD = 60
const BURST_AT = TITAN_DEFEAT.darkS + TITAN_DEFEAT.flashS
const EXIT_SECONDS = BURST_AT + TITAN_DEFEAT.sinkS + 0.4

const _cam = new THREE.Vector3()
const _p = new THREE.Vector3()
const _view = new THREE.Vector3()
const THROW = { at: new THREE.Vector3(), extra: TITAN_THROWS.quick } satisfies WaveRelease
/**
 * Seconds the risen Titan stays out of the rider's view before it sinks and climbs out ahead of it again: at 1 s, with its
 * climb, the turntable left 2-2.5 s with nothing to shoot (#1101).
 */
const RESURFACE_AWAY_S = 0.4
/** `rideDepth`'s bounds while he wades. */
const WADE_DEPTH = { depth: TITAN_RISE.wadeDepth, crownSlope: TITAN_WADE.crownSlope }

/** What it is doing: wading after the rider (the vents and heart), diving into the lake, riding the surge (#1389). */
const WADING = 0
const DIVING = 1
const SURFING = 2
const SURGE_LABEL = "He's Coming!"
/** The surge's lava: brighter than the lake, crusting to this once he falls. */
const SURGE_INTENSITY = 1.7
const CRUST_INTENSITY = 0.15

function totalHp(state: BossState): number {
  return state.hp.reduce((sum, hp) => sum + hp, 0)
}

function lavaBurst(x: number, y: number, z: number, trauma?: readonly [number, number]) {
  getExplosionPool()?.explode(_p.set(x, y, z), LAVA_BURST_DEATH_STYLE)
  if (trauma) shake(trauma)
}

function perchAhead(perch: Perch, input: PerchInput, spots: PerchConfig) {
  if (!pickPerch(perch, input, spots)) firstSlot(perch, input, spots)
}

/** Whether a spot has left where the rider looks now (`locateRider`). */
function outOfView(spot: Point2) {
  const dx = spot.x - _cam.x
  const dz = spot.z - _cam.z
  const ahead = dx * _view.x + dz * _view.z
  return ahead < TITAN_WADE.minAhead || Math.abs(Math.atan2(dz * _view.x - dx * _view.z, ahead)) > TITAN_WADE.maxOffAngle
}

/** The point `ahead` and `side` (+ right) of where the rider looks. */
function fromLook(out: Point2, ahead: number, side: number) {
  out.x = _cam.x + _view.x * ahead - _view.z * side
  out.z = _cam.z + _view.z * ahead + _view.x * side
}

/** Whether either shoulder vent is still in. */
const ventsLive = (state: BossFrame['state']) => weakPointHp(state, 'vent-l') > 0 || weakPointHp(state, 'vent-r') > 0

function throwCompany(event: string, root: THREE.Object3D) {
  THROW.at.copy(root.position).y += B.heart[1]
  eventBus.emit(event, THROW)
}

export default function MagmaTitan(props: BossProps) {
  const { track, groundFn } = props
  const camera = useThree((s) => s.camera)
  const armRefs = useRef<(THREE.Group | null)[]>([null, null])
  const legRefs = useRef<(THREE.Group | null)[]>([null, null])

  const octaves = useFbmOctaves()
  const waveRef = useRef<THREE.Mesh>(null)
  const wave = useMemo(() => ({ geo: createSurgeGeometry(), mat: createLavaMaterial(0.25, SURGE_INTENSITY, 'streak', octaves) }), [octaves])
  useDispose(wave)

  useEffect(
    () => () => {
      TITAN_CRACK_UNIFORMS.uGlow.value = 0
      TITAN_CRACK_UNIFORMS.uHeat.value = 1
      LAKE_GAIN.value = 1
    },
    [],
  )

  // Sparks off every hit that leaves the weak point standing (a destroyed one gets `TITAN_PART_DEATH_STYLE`).
  useEffect(() => {
    const onHit = (e: unknown) => {
      const hit = e as BossHitEvent
      if (hit.id === props.id && !hit.destroyed) getExplosionPool()?.explode(hit.position, TITAN_HIT_DEATH_STYLE)
    }
    return eventBus.on('boss:hit', onHit)
  }, [props.id])

  const { move, tell } = useMemo(() => {
    const input: PerchInput = {
      index: buildTrackIndex(track),
      avoid: [{ x: VOLCANO_SITE.x, z: VOLCANO_SITE.z, r: VOLCANO.baseRadius }],
      camera: { x: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
    }
    const pos: Perch = { x: 0, z: 0, slot: 0, sign: 1 }
    /** Where it is wading to, or the lake heaves. */
    const aim: Point2 = { x: 0, z: 0 }
    let placed = false
    let waded = 0
    let riseFrom = 0
    let riseS: number = TITAN_RISE.riseS
    let awayFor = 0
    let plunged = false
    /** Whether the view is taller than it is wide. */
    let upright = false
    let yaw = 0
    let glow = 0
    let burst = false
    let tellT = 0
    let heaves = 0
    let mode = WADING
    let diveAt = 0
    const surge: Surge = { gap: 0, rearAt: 0, caught: 0 }
    /** From the rider to the surge. */
    const heading: Point2 = { x: 0, z: -1 }
    let lastHp = 0
    let depth = 0
    let raised = 0
    /** 0-1: his chest held open once both vents are out, for the arms. */
    let bared = 0
    let gapAtDefeat = 0
    /** Boss age of the surge's last hit on him; -1 before its first. */
    let hitAt = -1
    let waveT = 0
    const sinceHit = (age: number) => (hitAt < 0 ? -1 : age - hitAt)
    /** Each weak point's last `retract`, for its opening tell. */
    const shut = WEAK_POINTS.map(() => false)

    /**
     * Each weak point shown or hidden on the beat (`titanShut`, or all shut while `hidden`), his crown too once he has cooled by night (`SURGE_NIGHT`), and its tell as it opens (#1750): a
     * crack of light and a hiss of sparks out of it, so the eye goes to it before the first shot.
     */
    const shutOnBeat = ({ parts, retract, state, age, sinceDefeat, night }: BossFrame, heartLive: boolean, hidden: boolean) => {
      const fighting = sinceDefeat < 0
      const crusted = night && crownCrusted(sinceHit(age))
      const vents = ventsLive(state)
      for (let i = 0; i < WEAK_POINTS.length; i++) {
        const { id } = WEAK_POINTS[i]
        const shutNow = fighting && weakPointHp(state, id) > 0 && (hidden || (crusted && id === 'crown') || titanShut(id, age, heartLive, vents))
        retract(id, shutNow)
        const part = parts.get(id)
        if (fighting && shut[i] && !shutNow && part) {
          part.getWorldPosition(_p)
          getExplosionPool()?.explode(_p, TITAN_OPEN_DEATH_STYLE)
          sfx().kill(0, 'hiss', placeSound(_p))
        }
        shut[i] = shutNow
      }
    }

    /** Once a frame, before anything reads `_cam`, `_view` or `input`. */
    const locateRider = () => {
      const proj = camera.projectionMatrix.elements
      upright = proj[0] > proj[5]
      camera.getWorldPosition(_cam)
      input.camera.x = _cam.x
      input.camera.z = _cam.z
      flatForward(camera, _view)
      input.forwardX = _view.x
      input.forwardZ = _view.z
    }

    /** The lake or the rock standing over it. */
    const surfaceY = (p: Point2) => Math.max(OVERFLOW.high, groundFn(p.x, p.z))

    /** The lava bursting up where he stands: he goes under, or climbs out. */
    const splash = (trauma?: readonly [number, number]) => lavaBurst(pos.x, surfaceY(pos) + 40, pos.z, trauma)

    /** The surge's wave, or the plunge's wall: `crest` high round (x, z), facing the rider; none at 0. */
    const drawWave = (x: number, y: number, z: number, crest: number, t: number, heat: number) => {
      const mesh = waveRef.current
      if (!mesh) return
      mesh.visible = crest > 0
      if (!mesh.visible) return
      mesh.position.set(x, y, z)
      mesh.rotation.y = yaw
      shapeSurge(mesh.geometry, crest, t)
      const { uTime, uIntensity } = (mesh.material as THREE.ShaderMaterial).uniforms
      uTime.value = t
      uIntensity.value = CRUST_INTENSITY + (SURGE_INTENSITY - CRUST_INTENSITY) * heat
    }

    // The tell: the lake heaves up round the car as the turntable turns it, embers flung out of it (level 5's `TITAN_THROWS.heave` waves, #2470).
    const tell = (dt: number) => {
      tellT += dt
      locateRider()
      if (tellT < heaves * TITAN_HEAVE.everyS) return
      heaves++
      fromLook(aim, TITAN_HEAVE.ahead, TITAN_HEAVE.side * Math.sin(heaves * 2.4))
      const y = surfaceY(aim)
      lavaBurst(aim.x, y + 30, aim.z, heaves === 1 ? RISE_TRAUMA : undefined)
      THROW.at.set(aim.x, y, aim.z)
      eventBus.emit(TITAN_THROWS.heave, THROW)
    }

    /** Phase 1: climbs out ahead of the rider and wades after it, the vents and heart on the beat. */
    const wade = (frame: BossFrame, heartLive: boolean) => {
      const { root, dt, age, sinceDefeat } = frame
      const fighting = sinceDefeat < 0

      // Out of the rider's view (level 5's turntable turns the car round as it climbs out, #937): it sinks unseen and
      // climbs out of a river ahead of the new view, at once while it is still climbing out, else once it has been
      // out of view for `RESURFACE_AWAY_S`.
      const risen = age - riseFrom >= riseS
      const away = placed && fighting && outOfView(pos)
      awayFor = away ? awayFor + dt : 0
      const sincePlunge = age - TITAN_PLUNGE.first
      const plunging = fighting && sincePlunge >= 0 && !plunged
      if (plunging) {
        if (sincePlunge < dt) splash(RISE_TRAUMA)
        plunged = sincePlunge >= TITAN_PLUNGE.downS
      }
      const resurface = plunging ? plunged : risen && awayFor >= RESURFACE_AWAY_S
      if (resurface) {
        riseFrom = age
        riseS = TITAN_RISE.resurfaceS
        awayFor = 0
      }
      // Still under the lava, or carried out of view as he climbs: his spot goes with the turntable, the same climb going on (#2292).
      if (!placed || (away && !risen) || (fighting && age - riseFrom <= riseS * TITAN_RISE.followShare)) {
        if (plunged) perchAhead(pos, input, upright ? TITAN_PHONE_PERCH : TITAN_NEAR_PERCH)
        else perchAhead(pos, input, upright ? TITAN_PHONE_FIRST_PERCH : TITAN_PERCH)
      }
      if (resurface) splash()

      // Each weak point opens and shuts on the beat (`titanShut`), shut while it climbs out of the lava that hides it (#2013).
      const climbing = age - riseFrom < riseS * TITAN_RISE.openShare
      shutOnBeat(frame, heartLive, climbing || plunging)
      const pound = fighting ? poundAmount(age) : 0
      bared += ((heartLive && !ventsLive(frame.state) ? 1 : 0) - bared) * (1 - Math.exp(-dt / SURGE.raiseTau))
      const open = fighting ? Math.max(bared, windowAmount(BEAT_WINDOW, age)) : 0
      if (fighting && poundBetween(age - dt, age)) {
        shake(POUND_TRAUMA)
        throwCompany(TITAN_THROWS.pound, root)
      }

      // Wades after the rider between beats, once it has climbed out; on an upright view after the plunge, right through them (`TITAN_PHONE_STRIDE`).
      const striding = plunged && upright
      const walking = !fighting || !risen ? 0 : striding ? 1 : 1 - open
      if (walking > 0) {
        const { x, z } = pos
        fromLook(aim, TITAN_WADE.ahead, striding ? TITAN_PHONE_STRIDE.side : plunged ? 0 : TITAN_WADE.side)
        wadeStep(pos, aim, (striding ? TITAN_PHONE_STRIDE.speed : TITAN_WADE.speed) * walking * dt)
        waded += Math.hypot(pos.x - x, pos.z - z)
      }

      const { x, z } = pos
      const target = Math.atan2(_cam.x - x, _cam.z - z)
      yaw = placed ? approachAngle(yaw, target, 1 - Math.exp(-dt / TURN_TAU)) : target
      const stride = strideAngle(waded)
      root.rotation.y = yaw
      root.rotation.z = Math.sin(stride) * TITAN_WADE.sway * walking
      const bob = Math.abs(Math.sin(stride)) * TITAN_WADE.bob * walking
      const base = surfaceY(pos)
      if (fighting) depth = rideDepth(Math.hypot(x - _cam.x, z - _cam.z), _cam.y - base, WADE_DEPTH)
      const under = plunging ? TITAN_RISE.depth * smooth(sincePlunge / TITAN_PLUNGE.downS) : 0
      root.position.set(x, base - depth + riseOffset(age - riseFrom, riseS) + bob + defeatSink(sinceDefeat) - under, z)
      if (!placed) {
        placed = true
        splash(RISE_TRAUMA)
      }

      // Arms: hanging, swung in to pound the chest, then spread while the heart is open.
      for (let i = 0; i < 2; i++) {
        const side = SIDES[i]
        const arm = armRefs.current[i]
        if (arm) {
          arm.rotation.x = -1.25 * pound - 0.25 * open + Math.sin(stride + i * Math.PI) * 0.3 * walking
          arm.rotation.z = side * (0.12 + 0.55 * open * (1 - pound) - 0.7 * pound)
        }
        const leg = legRefs.current[i]
        if (leg) leg.rotation.x = Math.sin(stride + i * Math.PI) * 0.35 * walking
      }
    }

    /**
     * The dive and the surge (#1389): it sinks into the lake, then bursts out of a wall of lava after the backwards car,
     * the front closing on it and knocked back by each hit (`surgeStep`); reaching the car it breaks over it (a heat flash,
     * trauma, the combo lost) and rears again further back. Its defeat carries the front on and crusts it black.
     */
    const surf = (frame: BossFrame, heartLive: boolean) => {
      const { root, state, dt, age, sinceDefeat } = frame
      const fighting = sinceDefeat < 0
      const sinceDive = age - diveAt
      const diving = mode === DIVING
      shutOnBeat(frame, heartLive, diving)
      if (diving && fighting && sinceDive >= SURGE.diveS) {
        mode = SURFING
        startSurge(surge, age)
        heading.x = _view.x
        heading.z = _view.z
        lastHp = totalHp(state)
      }
      if (mode === DIVING) {
        // Arms up over its head, under the lava.
        const u = smooth(sinceDive / SURGE.diveS)
        root.position.y = surfaceY(pos) - depth - TITAN_RISE.depth * u + defeatSink(sinceDefeat)
        for (let i = 0; i < 2; i++) {
          const arm = armRefs.current[i]
          if (arm) arm.rotation.x = -2.6 * u
        }
        return
      }

      if (fighting) {
        followLook(heading, _view, dt)
        const hpNow = totalHp(state)
        if (surgeStep(surge, dt, lastHp - hpNow, age)) {
          // It breaks over the car: lava and its heat flash fill the view.
          getExplosionPool()?.explode(_p.set(_cam.x + heading.x * CATCH_BURST_AHEAD, _cam.y, _cam.z + heading.z * CATCH_BURST_AHEAD), LAVA_BOMB_AIRBURST_DEATH_STYLE)
          shake(CATCH_TRAUMA)
          hazardHit('surge')
        }
        if (hpNow < lastHp) hitAt = age
        lastHp = hpNow
        gapAtDefeat = surge.gap
      }
      // Still once crusted: the car rides on away from it.
      if (sinceDefeat < SURGE.crustS) {
        const back = (fighting ? surge.gap : crustedGap(gapAtDefeat, sinceDefeat)) + SURGE.stand
        const side = surgeSide(age - surge.rearAt)
        pos.x = _cam.x + heading.x * back - heading.z * side
        pos.z = _cam.z + heading.z * back + heading.x * side
        waveT = age
      }
      const { x, z } = pos
      const sinceRear = age - surge.rearAt
      const crest = surgeCrest(sinceRear)
      // On the lake, or on the rock where the plain stands over it, so the ridges by the rails don't hide it.
      const base = surfaceY(pos)
      yaw = Math.atan2(-heading.x, -heading.z)
      root.rotation.y = yaw
      root.rotation.z = 0
      const bob = fighting ? Math.sin(age * 2.1) * SURGE.bob : 0
      // Still where he fell: his stoop follows the car only while he fights.
      if (fighting) depth = rideDepth(Math.hypot(x - _cam.x, z - _cam.z), _cam.y - base)
      root.position.set(x, base - depth - SURGE.rearFrom * (1 - smooth(sinceRear / SURGE.riseS)) + bob + defeatSink(sinceDefeat), z)
      // Arms out, riding it, then both fists over his head as his crown fails; they drop as he dies.
      const raise = fighting && weakPointHp(state, 'crown') <= SURGE.raiseAt * CROWN_HP ? 1 : 0
      raised += (raise - raised) * (1 - Math.exp(-dt / SURGE.raiseTau))
      for (let i = 0; i < 2; i++) {
        const arm = armRefs.current[i]
        if (arm) {
          arm.rotation.x = -0.5 - 2.2 * raised + Math.sin(age * 1.3 + i * Math.PI) * 0.15
          arm.rotation.z = SIDES[i] * (0.95 - 0.7 * raised)
        }
        const leg = legRefs.current[i]
        if (leg) leg.rotation.x = 0
      }

      drawWave(x + heading.x * SURGE.behind, base, z + heading.z * SURGE.behind, crest, waveT, surgeHeat(sinceDefeat))
    }

    const move = (frame: BossFrame) => {
      const { root, state, dt, age, sinceDefeat, night } = frame
      const fighting = sinceDefeat < 0
      locateRider()
      const heartLive = weakPointHp(state, 'heart') > 0
      // Into the lake once the vents and heart are out, or at the latest whatever is left (#1389).
      if (fighting && mode === WADING && placed && surgeDue(age, currentPhase(state) !== 0)) {
        mode = DIVING
        diveAt = age
        eventBus.emit('wave:announce', night ? SURGE_NIGHT.label : SURGE_LABEL)
        splash(RISE_TRAUMA)
      }
      root.rotation.order = 'YXZ'
      root.rotation.x = fighting ? 0 : -0.15 * Math.min(1, sinceDefeat / TITAN_DEFEAT.darkS)
      if (mode === WADING) wade(frame, heartLive)
      else {
        throwCompany(TITAN_THROWS.dive, root)
        surf(frame, heartLive)
      }
      const plunge = upright ? TITAN_PHONE_PLUNGE : TITAN_PLUNGE
      // The plunge's wall, until the surge takes its mesh.
      if (mode !== SURFING) {
        fromLook(aim, plunge.ahead, 0)
        drawWave(aim.x, OVERFLOW.high, aim.z, plunge.crest * windowAmount(plunge, age), age, 1)
      }

      // Cracks heat up as its hp drops; on defeat it goes black, flashes and bursts into lava chunks.
      glow += (crackGlow(hpFraction(state)) - glow) * (1 - Math.exp(-dt / GLOW_TAU))
      TITAN_CRACK_UNIFORMS.uGlow.value = glow
      const heat = !fighting ? 1 : age < TITAN_PLUNGE.first ? LAKE_HEAT.simmer : mode === WADING && age > plunge.standsAt ? LAKE_HEAT.black : LAKE_HEAT.blaze
      LAKE_GAIN.value += (heat - LAKE_GAIN.value) * (1 - Math.exp(-dt / LAKE_HEAT.tau))
      TITAN_CRACK_UNIFORMS.uHeat.value = defeatHeat(sinceDefeat)
      TITAN_OPEN_PAINT.value = openPulse(age) * (night && fighting ? crownHeat(sinceHit(age)) : 1)
      if (!fighting && !burst && sinceDefeat >= BURST_AT) {
        burst = true
        for (const p of TITAN_BREAK_POINTS) getExplosionPool()?.explode(_p.set(p[0], p[1], p[2]).applyMatrix4(root.matrixWorld), TITAN_BREAK_DEATH_STYLE)
        shake(BREAK_TRAUMA)
      }
    }

    return { move, tell }
  }, [track, groundFn, camera])

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    // Open: burning hotter than anything else on it; shut or not yet in play: a dull ember (#1750).
    const material = exposed ? TITAN_OPEN_MAT : TITAN_SHUT_MAT
    if (w.id === 'heart') return <mesh geometry={exposed ? TITAN_HEART_OPEN_GEO : TITAN_HEART_SHUT_GEO} material={material} />
    if (w.id === 'crown') return <mesh geometry={TITAN_CROWN_GEO} material={material} />
    return <mesh geometry={TITAN_VENT_GEO} material={material} scale={exposed ? 1 : SHUT_SCALE} />
  }, [])

  const body = (
    <>
      <mesh geometry={TITAN_BODY_GEO} material={TITAN_OBSIDIAN_MAT} />
      <mesh geometry={TITAN_HEAD_GEO} material={TITAN_OBSIDIAN_MAT} position={[...B.head]} />
      {SIDES.map((side, i) => (
        <group key={`arm-${side}`} ref={(g) => { armRefs.current[i] = g }} position={[side * B.shoulder[0], B.shoulder[1], B.shoulder[2]]}>
          <mesh geometry={TITAN_ARM_GEO} material={TITAN_OBSIDIAN_MAT} />
        </group>
      ))}
      {SIDES.map((side, i) => (
        <group key={`leg-${side}`} ref={(g) => { legRefs.current[i] = g }} position={[side * HIP[0], HIP[1], HIP[2]]}>
          <mesh geometry={TITAN_LEG_GEO} material={TITAN_OBSIDIAN_MAT} />
        </group>
      ))}
    </>
  )

  return (
    <>
    <BossBase
      {...props}
      spec={MAGMA_TITAN}
      move={move}
      tell={tell}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={EXIT_SECONDS}
      defeatBurst={encore.burst}
      fallScale={2.5}
      deathStyle={TITAN_PART_DEATH_STYLE}
    />
    <mesh ref={waveRef} geometry={wave.geo} material={wave.mat} visible={false} frustumCulled={false} />
    </>
  )
}
