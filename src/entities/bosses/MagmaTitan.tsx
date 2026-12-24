import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { placeSound, sfx } from '@/audio/sfx'
import { useFbmOctaves } from '@/canvas/useRenderBudget'
import { breakCombo } from '@/combat/comboRuntime.hot'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_DEFEAT_DEATH_STYLE } from '@/effects/deathStyles'
import {
  LAVA_BOMB_AIRBURST_DEATH_STYLE, LAVA_BURST_DEATH_STYLE, TITAN_BREAK_DEATH_STYLE, TITAN_HIT_DEATH_STYLE, TITAN_OPEN_DEATH_STYLE, TITAN_PART_DEATH_STYLE,
} from '@/effects/worldDeathStyles/volcanic'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { LAKE_GAIN, OVERFLOW } from '@/levels/environments/biomes/volcanic/overflow'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { createLavaMaterial } from '@/levels/environments/LavaShader'
import { VOLCANO, VOLCANO_SITE } from '@/levels/environments/volcanoGeometry'
import type { WaveRelease } from '@/entities/spawning/waveRelease'
import BossBase, { type BossFrame, type BossHitEvent, type BossProps } from './BossBase'
import { currentPhase, hpFraction, weakPointHp, type BossState, type WeakPointSpec } from './bossModel'
import { MAGMA_TITAN } from './bossSpecs'
import {
  TITAN_ARM_GEO, TITAN_BODY_GEO, TITAN_CRACK_UNIFORMS, TITAN_CROWN_GEO, TITAN_HEAD_GEO, TITAN_HEART_OPEN_GEO,
  TITAN_HEART_SHUT_GEO, TITAN_LEG_GEO, TITAN_OBSIDIAN_MAT, TITAN_OPEN_MAT, TITAN_OPEN_PAINT, TITAN_SHUT_MAT, TITAN_VENT_GEO,
} from './titanAssets'
import { firstSlot, pickPerch, type Perch, type PerchConfig, type PerchInput } from './scorpionMotion.hot'
import { approachAngle, flatForward } from './bossAim.hot'
import { smooth, windowAmount } from './bossCycle.hot'
import {
  LAKE_HEAT, TITAN_BEAT, TITAN_BREAK_POINTS, TITAN_DEFEAT, TITAN_HEAVE, TITAN_NEAR_PERCH, TITAN_PERCH, TITAN_PHONE_PERCH, TITAN_PLUNGE, TITAN_RISE, TITAN_THROWS, TITAN_WADE, crackGlow, defeatHeat, defeatSink, openPulse,
  poundAmount, poundBetween, riseOffset, strideAngle, titanShut, wadeStep, type Point2,
} from './titanMotion.hot'
import { SURGE, crustedGap, rideDepth, startSurge, surgeCrest, surgeDue, surgeHeat, surgeStep, type Surge } from './titanSurge.hot'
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
/** The surge follows where the rider looks, eased so the track's sway doesn't swing it. */
const HEADING_TAU = 0.6

function totalHp(state: BossState): number {
  return state.hp.reduce((sum, hp) => sum + hp, 0)
}

function shake(trauma: readonly [number, number]) {
  eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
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

function throwCompany(event: string, root: THREE.Object3D) {
  THROW.at.copy(root.position).y += B.heart[1]
  eventBus.emit(event, THROW)
}

/**
 * Each weak point shown or hidden on the beat (`BossFrame.retract`), and its tell as it opens (#1750): a crack of light
 * and a hiss of sparks out of it, so the eye goes to it before the first shot.
 */
function shutOnBeat({ parts, retract }: BossFrame, shut: boolean[], i: number, shutNow: boolean, fighting: boolean) {
  const id = WEAK_POINTS[i].id
  retract(id, shutNow)
  const part = parts.get(id)
  if (fighting && shut[i] && !shutNow && part) {
    part.getWorldPosition(_p)
    getExplosionPool()?.explode(_p, TITAN_OPEN_DEATH_STYLE)
    sfx().kill(0, 'hiss', placeSound(_p))
  }
  shut[i] = shutNow
}

export default function MagmaTitan(props: BossProps) {
  const { track, groundFn } = props
  const camera = useThree((s) => s.camera)
  const portrait = useThree((s) => s.size.width < s.size.height)
  const armRefs = useRef<(THREE.Group | null)[]>([null, null])
  const legRefs = useRef<(THREE.Group | null)[]>([null, null])

  const input = useMemo<PerchInput>(
    () => ({
      index: buildTrackIndex(track),
      avoid: [{ x: VOLCANO_SITE.x, z: VOLCANO_SITE.z, r: VOLCANO.baseRadius }],
      camera: { x: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
    }),
    [track],
  )

  const sim = useMemo(
    () => ({
      pos: { x: 0, z: 0, slot: 0, sign: 1 } as Perch,
      /** Where it is wading to, or the lake heaves. */
      aim: { x: 0, z: 0 } as Point2,
      placed: false,
      waded: 0,
      riseFrom: 0,
      riseS: TITAN_RISE.riseS as number,
      awayFor: 0,
      plunged: false,
      yaw: 0,
      glow: 0,
      burst: false,
      tell: 0,
      heaves: 0,
      mode: WADING as number,
      diveAt: 0,
      surge: { gap: 0, rearAt: 0, caught: 0 } as Surge,
      hx: 0,
      hz: -1,
      hp: 0,
      depth: 0,
      raised: 0,
      gapAtDefeat: 0,
      waveT: 0,
      /** Each weak point's last `retract`, for its opening tell. */
      shut: WEAK_POINTS.map(() => false),
    }),
    [],
  )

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
    eventBus.on('boss:hit', onHit)
    return () => eventBus.off('boss:hit', onHit)
  }, [props.id])

  /** Once a frame, before anything reads `_cam`, `_view` or `input`. */
  const locateRider = useCallback(() => {
    camera.getWorldPosition(_cam)
    input.camera.x = _cam.x
    input.camera.z = _cam.z
    flatForward(camera, _view)
    input.forwardX = _view.x
    input.forwardZ = _view.z
  }, [camera, input])

  /** The lake or the rock standing over it. */
  const surfaceY = useCallback((p: Point2) => Math.max(OVERFLOW.high, groundFn(p.x, p.z)), [groundFn])

  /** The lava bursting up where he stands: he goes under, or climbs out. */
  const splash = useCallback((trauma?: readonly [number, number]) => lavaBurst(sim.pos.x, surfaceY(sim.pos) + 40, sim.pos.z, trauma), [sim, surfaceY])

  /** The surge's wave, or the plunge's wall: `crest` high round (x, z), facing the rider; none at 0. */
  const drawWave = useCallback(
    (x: number, y: number, z: number, crest: number, t: number, heat: number) => {
      const mesh = waveRef.current
      if (!mesh) return
      mesh.visible = crest > 0
      if (!mesh.visible) return
      mesh.position.set(x, y, z)
      mesh.rotation.y = sim.yaw
      shapeSurge(wave.geo, crest, t)
      wave.mat.uniforms.uTime.value = t
      wave.mat.uniforms.uIntensity.value = CRUST_INTENSITY + (SURGE_INTENSITY - CRUST_INTENSITY) * heat
    },
    [sim, wave],
  )

  // The tell: the lake heaves up round the car as the turntable turns it, embers flung out of it (level 5's `TITAN_THROWS.heave` waves, #2470).
  const tell = useCallback(
    (dt: number) => {
      sim.tell += dt
      locateRider()
      if (sim.tell < sim.heaves * TITAN_HEAVE.everyS) return
      sim.heaves++
      fromLook(sim.aim, TITAN_HEAVE.ahead, TITAN_HEAVE.side * Math.sin(sim.heaves * 2.4))
      const y = surfaceY(sim.aim)
      lavaBurst(sim.aim.x, y + 30, sim.aim.z, sim.heaves === 1 ? RISE_TRAUMA : undefined)
      THROW.at.set(sim.aim.x, y, sim.aim.z)
      eventBus.emit(TITAN_THROWS.heave, THROW)
    },
    [sim, locateRider, surfaceY],
  )

  /** Phase 1: climbs out ahead of the rider and wades after it, the vents and heart on the beat. */
  const wade = useCallback(
    (frame: BossFrame, heartLive: boolean) => {
      const { root, state, dt, age, sinceDefeat } = frame
      const fighting = sinceDefeat < 0

      // Out of the rider's view (level 5's turntable turns the car round as it climbs out, #937): it sinks unseen and
      // climbs out of a river ahead of the new view, at once while it is still climbing out, else once it has been
      // out of view for `RESURFACE_AWAY_S`.
      const risen = age - sim.riseFrom >= sim.riseS
      const away = sim.placed && fighting && outOfView(sim.pos)
      sim.awayFor = away ? sim.awayFor + dt : 0
      const sincePlunge = age - TITAN_PLUNGE.first
      const plunging = fighting && sincePlunge >= 0 && !sim.plunged
      if (plunging) {
        if (sincePlunge < dt) splash(RISE_TRAUMA)
        sim.plunged = sincePlunge >= TITAN_PLUNGE.downS
      }
      const resurface = plunging ? sim.plunged : risen && sim.awayFor >= RESURFACE_AWAY_S
      if (resurface) {
        sim.riseFrom = age
        sim.riseS = TITAN_RISE.resurfaceS
        sim.awayFor = 0
      }
      // Still under the lava, or carried out of view as he climbs: his spot goes with the turntable, the same climb going on (#2292).
      if (!sim.placed || (away && !risen) || (fighting && age - sim.riseFrom <= sim.riseS * TITAN_RISE.followShare)) {
        perchAhead(sim.pos, input, !sim.plunged ? TITAN_PERCH : portrait ? TITAN_PHONE_PERCH : TITAN_NEAR_PERCH)
      }
      if (resurface) splash()

      // Each weak point opens and shuts on the beat (`titanShut`), shut while it climbs out of the lava that hides it (#2013).
      const climbing = age - sim.riseFrom < sim.riseS * TITAN_RISE.openShare
      for (let i = 0; i < WEAK_POINTS.length; i++) {
        const w = WEAK_POINTS[i].id
        shutOnBeat(frame, sim.shut, i, fighting && weakPointHp(state, w) > 0 && (climbing || plunging || titanShut(w, age, heartLive)), fighting)
      }
      const pound = fighting ? poundAmount(age) : 0
      const open = fighting ? windowAmount(TITAN_BEAT, age) : 0
      if (fighting && poundBetween(age - dt, age)) {
        shake(POUND_TRAUMA)
        throwCompany(TITAN_THROWS.pound, root)
      }

      // Wades after the rider between beats, once it has climbed out.
      const walking = fighting && risen ? 1 - open : 0
      if (walking > 0) {
        const { x, z } = sim.pos
        fromLook(sim.aim, TITAN_WADE.ahead, sim.plunged ? 0 : TITAN_WADE.side)
        wadeStep(sim.pos, sim.aim, TITAN_WADE.speed * walking * dt)
        sim.waded += Math.hypot(sim.pos.x - x, sim.pos.z - z)
      }

      const { x, z } = sim.pos
      const target = Math.atan2(_cam.x - x, _cam.z - z)
      sim.yaw = sim.placed ? approachAngle(sim.yaw, target, 1 - Math.exp(-dt / TURN_TAU)) : target
      const stride = strideAngle(sim.waded)
      root.rotation.y = sim.yaw
      root.rotation.z = Math.sin(stride) * TITAN_WADE.sway * walking
      const bob = Math.abs(Math.sin(stride)) * TITAN_WADE.bob * walking
      const base = surfaceY(sim.pos)
      if (fighting) sim.depth = rideDepth(Math.hypot(x - _cam.x, z - _cam.z), _cam.y - base, WADE_DEPTH)
      const under = plunging ? TITAN_RISE.depth * smooth(sincePlunge / TITAN_PLUNGE.downS) : 0
      root.position.set(x, base - sim.depth + riseOffset(age - sim.riseFrom, sim.riseS) + bob + defeatSink(sinceDefeat) - under, z)
      if (!sim.placed) {
        sim.placed = true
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
    },
    [surfaceY, sim, input, splash, portrait],
  )

  /**
   * The dive and the surge (#1389): it sinks into the lake, then bursts out of a wall of lava after the backwards car,
   * the front closing on it and knocked back by each hit (`surgeStep`); reaching the car it breaks over it (a heat flash,
   * trauma, the combo lost) and rears again further back. Its defeat carries the front on and crusts it black.
   */
  const surf = useCallback(
    (frame: BossFrame, heartLive: boolean) => {
      const { root, state, dt, age, sinceDefeat } = frame
      const fighting = sinceDefeat < 0
      const sinceDive = age - sim.diveAt
      const diving = sim.mode === DIVING
      for (let i = 0; i < WEAK_POINTS.length; i++) {
        const w = WEAK_POINTS[i].id
        shutOnBeat(frame, sim.shut, i, fighting && weakPointHp(state, w) > 0 && (diving || titanShut(w, age, heartLive)), fighting)
      }
      if (diving && fighting && sinceDive >= SURGE.diveS) {
        sim.mode = SURFING
        startSurge(sim.surge, age)
        sim.hx = _view.x
        sim.hz = _view.z
        sim.hp = totalHp(state)
      }
      if (sim.mode === DIVING) {
        // Arms up over its head, under the lava.
        const u = smooth(sinceDive / SURGE.diveS)
        root.position.y = surfaceY(sim.pos) - sim.depth - TITAN_RISE.depth * u + defeatSink(sinceDefeat)
        for (let i = 0; i < 2; i++) {
          const arm = armRefs.current[i]
          if (arm) arm.rotation.x = -2.6 * u
        }
        return
      }

      if (fighting) {
        const k = 1 - Math.exp(-dt / HEADING_TAU)
        sim.hx += (_view.x - sim.hx) * k
        sim.hz += (_view.z - sim.hz) * k
        const n = Math.hypot(sim.hx, sim.hz) || 1
        sim.hx /= n
        sim.hz /= n
        const hp = totalHp(state)
        if (surgeStep(sim.surge, dt, sim.hp - hp, age)) {
          // It breaks over the car: lava and its heat flash fill the view.
          getExplosionPool()?.explode(_p.set(_cam.x + sim.hx * CATCH_BURST_AHEAD, _cam.y, _cam.z + sim.hz * CATCH_BURST_AHEAD), LAVA_BOMB_AIRBURST_DEATH_STYLE)
          shake(CATCH_TRAUMA)
          breakCombo()
        }
        sim.hp = hp
        sim.gapAtDefeat = sim.surge.gap
      }
      // Still once crusted: the car rides on away from it.
      if (sinceDefeat < SURGE.crustS) {
        const back = (fighting ? sim.surge.gap : crustedGap(sim.gapAtDefeat, sinceDefeat)) + SURGE.stand
        sim.pos.x = _cam.x + sim.hx * back
        sim.pos.z = _cam.z + sim.hz * back
        sim.waveT = age
      }
      const { x, z } = sim.pos
      const sinceRear = age - sim.surge.rearAt
      const crest = surgeCrest(sinceRear)
      // On the lake, or on the rock where the plain stands over it, so the ridges by the rails don't hide it.
      const base = surfaceY(sim.pos)
      sim.yaw = Math.atan2(-sim.hx, -sim.hz)
      root.rotation.y = sim.yaw
      root.rotation.z = 0
      const bob = fighting ? Math.sin(age * 2.1) * SURGE.bob : 0
      // Still where he fell: his stoop follows the car only while he fights.
      if (fighting) sim.depth = rideDepth(Math.hypot(x - _cam.x, z - _cam.z), _cam.y - base)
      root.position.set(x, base - sim.depth - SURGE.rearFrom * (1 - smooth(sinceRear / SURGE.riseS)) + bob + defeatSink(sinceDefeat), z)
      // Arms out, riding it, then both fists over his head as his crown fails; they drop as he dies.
      const raise = fighting && weakPointHp(state, 'crown') <= SURGE.raiseAt * CROWN_HP ? 1 : 0
      sim.raised += (raise - sim.raised) * (1 - Math.exp(-dt / SURGE.raiseTau))
      for (let i = 0; i < 2; i++) {
        const arm = armRefs.current[i]
        if (arm) {
          arm.rotation.x = -0.5 - 2.2 * sim.raised + Math.sin(age * 1.3 + i * Math.PI) * 0.15
          arm.rotation.z = SIDES[i] * (0.95 - 0.7 * sim.raised)
        }
        const leg = legRefs.current[i]
        if (leg) leg.rotation.x = 0
      }

      drawWave(x + sim.hx * SURGE.behind, base, z + sim.hz * SURGE.behind, crest, sim.waveT, surgeHeat(sinceDefeat))
    },
    [surfaceY, sim, drawWave],
  )

  const move = useCallback(
    (frame: BossFrame) => {
      const { root, state, dt, age, sinceDefeat } = frame
      const fighting = sinceDefeat < 0
      locateRider()
      const heartLive = weakPointHp(state, 'heart') > 0
      // Into the lake once the vents and heart are out, or at the latest whatever is left (#1389).
      if (fighting && sim.mode === WADING && sim.placed && surgeDue(age, currentPhase(state) !== 0)) {
        sim.mode = DIVING
        sim.diveAt = age
        eventBus.emit('wave:announce', SURGE_LABEL)
        splash(RISE_TRAUMA)
      }
      root.rotation.order = 'YXZ'
      root.rotation.x = fighting ? 0 : -0.15 * Math.min(1, sinceDefeat / TITAN_DEFEAT.darkS)
      if (sim.mode === WADING) wade(frame, heartLive)
      else {
        throwCompany(TITAN_THROWS.dive, root)
        surf(frame, heartLive)
      }
      // The plunge's wall, until the surge takes its mesh.
      if (sim.mode !== SURFING) {
        fromLook(sim.aim, TITAN_PLUNGE.ahead, 0)
        drawWave(sim.aim.x, OVERFLOW.high, sim.aim.z, TITAN_PLUNGE.crest * windowAmount(TITAN_PLUNGE, age), age, 1)
      }

      // Cracks heat up as its hp drops; on defeat it goes black, flashes and bursts into lava chunks.
      sim.glow += (crackGlow(hpFraction(state)) - sim.glow) * (1 - Math.exp(-dt / GLOW_TAU))
      TITAN_CRACK_UNIFORMS.uGlow.value = sim.glow
      const heat = !fighting || age < TITAN_PLUNGE.first ? 1 : sim.mode === WADING && age > TITAN_PLUNGE.standsAt ? LAKE_HEAT.black : LAKE_HEAT.blaze
      LAKE_GAIN.value += (heat - LAKE_GAIN.value) * (1 - Math.exp(-dt / LAKE_HEAT.tau))
      TITAN_CRACK_UNIFORMS.uHeat.value = defeatHeat(sinceDefeat)
      TITAN_OPEN_PAINT.value = openPulse(age)
      if (!fighting && !sim.burst && sinceDefeat >= BURST_AT) {
        sim.burst = true
        for (const p of TITAN_BREAK_POINTS) getExplosionPool()?.explode(_p.set(p[0], p[1], p[2]).applyMatrix4(root.matrixWorld), TITAN_BREAK_DEATH_STYLE)
        shake(BREAK_TRAUMA)
      }
    },
    [locateRider, wade, surf, splash, drawWave, sim],
  )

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
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
      deathStyle={TITAN_PART_DEATH_STYLE}
    />
    <mesh ref={waveRef} geometry={wave.geo} material={wave.mat} visible={false} frustumCulled={false} />
    </>
  )
}
