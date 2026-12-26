import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { breakCombo } from '@/combat/comboRuntime.hot'
import { creditTo, shooter, type Player } from '@/combat/hitFeedback'
import { getCollisionTargets, isEnemyTarget, processHit, registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import type { EnemyHitEvent } from '@/combat/CollisionManager'
import { drakeSlots, releaseDrake, type DrakeSlot } from '@/entities/enemies/drakeCarry'
import { placeSound, sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { gameClockStep } from '@/core/gameClock'
import { LAVA_BOMB_AIRBURST_DEATH_STYLE, LAVA_BURST_DEATH_STYLE } from '@/effects/worldDeathStyles/volcanic'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { mirrorX } from '@/combat/mirror'
import { RUN_SECONDS } from '@/levels/pacing'
import { airburstBonus } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { recordAirburst, recordDrakeCatch } from '@/testing/e2eState'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProfile } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { MechanicProps } from '@/levels/levelMechanics'
import { buildTrackIndex } from '../../shared/trackClearance'
import {
  DRAKE_CATCH, LAVA_BOMB, aimAt, airburstLabel, bombAt, bombLanding, carryAt, clawPoint, coneSurfaceY, craterMouth, dropAt, dropBursts, droppedLabel,
  flingAt, flingStart, inBlast, landingDistance, leaveAt, nearestDistance, swoopAt, type LavaBombSpec,
} from './lavaBomb'
import { volcanoBaseY } from './volcanoShared'
import { useDispose } from '../../shared/useDispose'

/** Embers drawn behind each bomb, a flight-fraction step apart, shrinking and dimming. */
const TRAIL = 6
const TRAIL_STEP = 0.012
/** The landing's thump: a small kick (the eruption's is 0.5). */
const LANDING_TRAUMA = 0.2
const LANDING_TRAUMA_MS = 300
/** An aim point is never lower than this over the ground: a knot of golems on the ground is caught from just above it. */
const AIM_MIN_HEIGHT = 100
/** How fast a climbing bomb's aim follows the knot it heads for (1/s). */
const AIM_FOLLOW = 3
/** The landing beside an aim point is looked for this far along the track from the rider. */
const AIM_TRACK_SPAN = 2 * LAVA_BOMB.aimRange

/** A bomb time the level clock jumped past by more than this (a smoke step's `rideTo`) is skipped, not thrown late. */
const STALE_S = 1
/** Thrown from the crater; in a drake's claws; falling from a shot drake's; flung at the car. */
type Stage = 'thrown' | 'carried' | 'dropped' | 'flung'

interface Bomb {
  id: string
  live: boolean
  /** A collision target: from its hang at the aim to its landing (`fly`). */
  armed: boolean
  /** Heading for a knot of enemies, not just over its landing. */
  aimed: boolean
  /** Past the top of its climb, its landing picked. */
  dropping: boolean
  age: number
  aim: THREE.Vector3
  to: THREE.Vector3
  pos: THREE.Vector3
  /** A drake goes for it (`LavaBombSpec.caught`, #1387). */
  caught: boolean
  /** The drake flying for it or carrying it, and the flight share it set off at. */
  drake: DrakeSlot | null
  claimS: number
  stage: Stage
  /** Who shot the drake that dropped it: its burst is theirs. */
  by: Player | null
  stageAge: number
  /** The swoop's start (the drake's place as it left its circle); the catch point; a drop's or a fling's start. */
  from: THREE.Vector3
  /** Where the carrying drake flings from. */
  end: THREE.Vector3
  /** Its speed in the claws, which a dropped bomb keeps. */
  vel: THREE.Vector3
  /** The drake leaving after its fling, or its bomb shot before the catch (on after the bomb bursts): the seconds it has, where from and which way. */
  leaver: DrakeSlot | null
  leaveAge: number
  leaveFrom: THREE.Vector3
  leaveX: number
  leaveZ: number
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()
const _c = new THREE.Color()
const _ndc = new THREE.Vector3()
const _fwd = new THREE.Vector3()
const _aim = new THREE.Vector3()
const _d = new THREE.Vector3()
const _prev = new THREE.Vector3()

/** Puts a claimed drake at `at` this frame, nosing the way it moved. */
function steer(slot: DrakeSlot, at: THREE.Vector3) {
  const dx = at.x - slot.to.x
  const dz = at.z - slot.to.z
  if (dx * dx + dz * dz > 1e-4) slot.yaw = Math.atan2(dx, dz)
  slot.to.copy(at)
}

/** A crust of dark rock split by glowing cracks: per-vertex colours over HDR, so Bloom lifts the cracks. */
function buildBombGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 1)
  const pos = geometry.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    // A crack wherever a band of a fixed wave crosses the surface: deterministic, no rng.
    const crack = Math.abs(Math.sin(pos.getX(i) * 5.1 + pos.getY(i) * 3.7) + Math.sin(pos.getZ(i) * 4.3)) < 0.4
    const [r, g, b] = crack ? [2.6, 0.8, 0.12] : [0.3, 0.06, 0.02]
    colors.set([r, g, b], i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

type Props = Pick<MechanicProps<LavaBombSpec>, 'config' | 'track' | 'speeds' | 'groundFn' | 'heightFn'>

/**
 * Level 5's lava bombs (#1377, `lavaBomb.ts`, its `mechanics.lavaBombs`): at each of `spec.at`'s level seconds the crater throws one into the thickest
 * knot of enemies ahead of the rider, where it hangs before dropping beside the rails. Each is a `prop` collision target from its hang to its landing (the e2e player counts it as shootable); shot,
 * it airbursts, killing every enemy in `LAVA_BOMB.blastRadius` with an "Airburst ×N!" bonus; unshot, it lands in a splash
 * of lava with a thump. A bomb in `spec.caught` is a drake's (#1387, `DRAKE_CATCH`): the drake swoops on it at its hang, carries
 * it on a pass to beside the track ahead and flings it short of the rails (a jolt, the combo lost); shot on the way, the
 * drake drops it and it bursts where it lands ("Dropped it!", the airburst's bonus). One InstancedMesh draws the bombs and
 * their ember trails.
 */
export default function LavaBombs({ config: spec, track, speeds, groundFn, heightFn }: Props) {
  const baseY = volcanoBaseY(heightFn)
  const runId = useGameStore((s) => s.runId)
  const getThree = useThree((s) => s.get)
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const assets = useMemo(
    () => ({ geometry: buildBombGeometry(), material: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) }),
    [],
  )
  useDispose(assets)

  const api = useMemo(() => {
    const profile = rideProfile(track, speeds, RUN_SECONDS)
    const index = buildTrackIndex(track)
    const crater = craterMouth(baseY)
    const bombs = Array.from({ length: LAVA_BOMB.pool }, (_, i): Bomb => ({
      id: `lava-bomb:${i}`, live: false, armed: false, aimed: false, dropping: false, age: 0, aim: new THREE.Vector3(), to: new THREE.Vector3(), pos: new THREE.Vector3(),
      caught: false, drake: null, claimS: 0, stage: 'thrown', by: null, stageAge: 0, from: new THREE.Vector3(), end: new THREE.Vector3(), vel: new THREE.Vector3(),
      leaver: null, leaveAge: 0, leaveFrom: new THREE.Vector3(), leaveX: 0, leaveZ: 0,
    }))
    let next = 0

    /** Sends `slot` off along the heading (`dx`, `dz`), climbing, out of the fight (`leave`). */
    const sendOff = (b: Bomb, slot: DrakeSlot, dx: number, dz: number) => {
      b.leaver = slot
      b.leaveAge = 0
      b.leaveFrom.copy(slot.to)
      b.leaveX = dx
      b.leaveZ = dz
    }

    const drop = (b: Bomb) => {
      b.live = false
      unregisterCollisionTarget(b.id)
      // A drake still swooping for it (its bomb shot before the catch, the blast short of it) flies on the way it was
      // nosing and up, out of the fight, not back to its circle in one frame (#1680).
      if (b.drake) sendOff(b, b.drake, Math.sin(b.drake.yaw), Math.cos(b.drake.yaw))
      b.drake = null
    }

    const groundAt = (x: number, z: number) => Math.max(groundFn(x, z), baseY + coneSurfaceY(x, z))

    /** The popup over the burst, as `LevelScene`'s KillProjector places a kill's. */
    const popup = (at: THREE.Vector3, label: string, bonus: number, multiplier: number) => {
      const { camera, size } = getThree()
      _ndc.copy(at).project(camera)
      eventBus.emit('score-popup:screen', {
        screenX: ((mirrorX() * _ndc.x + 1) / 2) * size.width,
        screenY: ((1 - _ndc.y) / 2) * size.height,
        multiplier,
        score: Math.round(bonus * multiplier),
        label,
        big: true,
      })
    }

    const burst = (b: Bomb) => {
      if (!b.live) return false
      const dropped = b.stage === 'dropped'
      if (b.stage !== 'thrown') recordDrakeCatch(dropped ? 'dropped' : 'shot in the claws')
      drop(b)
      // Every enemy in the blast is hit as a shot would hit it (scored, `enemy:hit`), with no shot to count for accuracy.
      // Walked backwards: each kill unregisters its target. Boss parts and a boss's projectiles are never in it.
      let kills = 0
      const targets = getCollisionTargets()
      for (let i = targets.length - 1; i >= 0; i--) {
        const t = targets[i]
        if (!t || !isEnemyTarget(t) || t.id.startsWith('boss') || !inBlast(b.pos, t.getPosition())) continue
        processHit(t, false)
        kills++
      }
      const store = useGameStore.getState()
      const bonus = airburstBonus(kills)
      if (bonus > 0) store.addScore(bonus)
      if (kills > 0) popup(b.pos, dropped ? droppedLabel(kills) : airburstLabel(kills), bonus, store.combo.multiplier)
      getExplosionPool()?.explode(b.pos, LAVA_BOMB_AIRBURST_DEATH_STYLE)
      sfx().fireworkPop()
      sfx().kill(1, 'crunch', placeSound(b.pos))
      recordAirburst(kills, bonus * store.combo.multiplier)
      return true
    }

    /** The live enemies ahead of the rider within the aim's range: where a bomb can aim. */
    const ahead: THREE.Vector3[] = []
    const enemiesAhead = (camera: THREE.Camera) => {
      camera.getWorldDirection(_fwd)
      ahead.length = 0
      for (const t of getCollisionTargets()) {
        const p = t.getPosition()
        if (!isEnemyTarget(t) || t.id.startsWith('boss') || p.y < -9000) continue
        _p.copy(p).sub(camera.position)
        if (_p.dot(_fwd) > 0 && _p.lengthSq() < LAVA_BOMB.aimRange * LAVA_BOMB.aimRange) ahead.push(p)
      }
      return ahead
    }

    /** Where `b` heads for now, into `_aim`: the thickest knot of enemies ahead, or over its landing with none; above the ground. */
    const aimFor = (b: Bomb) => {
      const { camera } = getThree()
      b.aimed = aimAt(enemiesAhead(camera), camera.position, _aim) >= LAVA_BOMB.aimMin
      if (!b.aimed) _aim.copy(b.to).setY(b.to.y + LAVA_BOMB.hang)
      else if (b.caught) _aim.y += DRAKE_CATCH.over
      _aim.y = Math.max(_aim.y, groundFn(_aim.x, _aim.z) + AIM_MIN_HEIGHT, baseY + coneSurfaceY(_aim.x, _aim.z) + AIM_MIN_HEIGHT)
    }

    /**
     * Sends a drake for `b`: one circling in range and not already sent, out of the frame first (it swoops into view with
     * the catch, a surprise, not a drake the rider was already shooting at), then the furthest. None in play yet (or the one
     * sent was shot on its way): it tries again next frame, until `DRAKE_CATCH.claimBy` of the climb.
     */
    const claim = (b: Bomb, s: number) => {
      const { camera } = getThree()
      const targets = getCollisionTargets()
      let best: DrakeSlot | null = null
      let bestScore = -1
      const slots = drakeSlots()
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i]
        if (!slot.pos || slot.claimed) continue
        const d = slot.pos.distanceTo(camera.position)
        if (d > DRAKE_CATCH.claimRange) continue
        _ndc.copy(slot.pos).project(camera)
        const inFrame = _ndc.z < 1 && Math.abs(_ndc.x) < 1 && Math.abs(_ndc.y) < 1
        const score = d + (inFrame ? 0 : DRAKE_CATCH.claimRange)
        if (score <= bestScore) continue
        let alive = false
        for (let i = 0; i < targets.length && !alive; i++) alive = targets[i].id === slot.id
        if (!alive) continue
        best = slot
        bestScore = score
      }
      if (!best?.pos) return
      best.claimed = true
      best.gone = false
      best.to.copy(best.pos)
      b.drake = best
      b.from.copy(best.pos)
      b.claimS = s
      recordDrakeCatch('sent')
    }

    /** At the top of the climb, the drake has it: its pass to beside the track ahead, and the fling's landing, short of the rails. */
    const catchBomb = (b: Bomb, slot: DrakeSlot, levelTime: number) => {
      b.stage = 'carried'
      b.stageAge = 0
      b.from.copy(slot.to)
      const distance = distanceAtT(track, rideProgress()) + riddenBetween(profile, levelTime, levelTime + DRAKE_CATCH.carryS + DRAKE_CATCH.flingS) + LAVA_BOMB.lead
      const landing = bombLanding(track, index, distance, groundFn, baseY, b.from)
      b.to.set(landing.x, landing.y, landing.z)
      const start = flingStart(track, distance, landing)
      b.end.set(start.x, start.y, start.z)
      b.vel.set(0, 0, 0)
      recordDrakeCatch('caught')
    }

    const launch = (levelTime: number, caught: boolean) => {
      let b: Bomb | undefined
      for (let i = 0; i < bombs.length && !b; i++) if (!bombs[i].live) b = bombs[i]
      if (!b) return
      const landing = bombLanding(track, index, landingDistance(profile, distanceAtT(track, rideProgress()), levelTime), groundFn, baseY)
      b.to.set(landing.x, landing.y, landing.z)
      aimFor(b)
      b.aim.copy(_aim)
      b.pos.set(crater.x, crater.y, crater.z)
      b.age = 0
      b.live = true
      b.armed = false
      b.dropping = false
      b.caught = caught
      b.drake = null
      b.stage = 'thrown'
      sfx().fireworkWhistle(LAVA_BOMB.flightS / 2, useGameStore.getState().timeScale)
    }

    const arm = (b: Bomb) => {
      if (b.armed) return
      b.armed = true
      registerCollisionTarget({
        id: b.id,
        kind: 'prop',
        getPosition: () => b.pos,
        radiusSq: LAVA_BOMB.hitRadius * LAVA_BOMB.hitRadius,
        onHit: () => burst(b),
      })
    }

    /** The unshot fling bursts short of the rails: a splash, a jolt, the combo gone. */
    const flingLands = (b: Bomb) => {
      drop(b)
      getExplosionPool()?.explode(b.to, LAVA_BURST_DEATH_STYLE)
      eventBus.emit(CAMERA_TRAUMA_EVENT, DRAKE_CATCH.flingTrauma, LANDING_TRAUMA_MS)
      breakCombo()
      sfx().kill(1, 'crunch', placeSound(b.to))
      recordDrakeCatch('flung')
    }

    /** The pass is over: the bomb goes in at the rails, the drake on along its pass and up, out of the fight. */
    const fling = (b: Bomb, slot: DrakeSlot) => {
      _d.set(b.end.x - b.from.x, 0, b.end.z - b.from.z).normalize()
      sendOff(b, slot, _d.x, _d.z)
      b.drake = null
      b.stage = 'flung'
      b.stageAge = 0
      b.from.copy(b.pos)
      sfx().fireworkWhistle(DRAKE_CATCH.flingS, useGameStore.getState().timeScale)
    }

    return {
      bombs,
      crater,
      drop,
      /** The drake carrying `b` was shot: the bomb falls from its claws. Before the catch, the bomb flies on alone. */
      drakeHit(id: string) {
        for (const b of bombs) {
          if (!b.live || b.drake?.id !== id) continue
          b.drake = null
          if (b.stage !== 'carried') continue
          b.stage = 'dropped'
          b.by = shooter.now
          b.stageAge = 0
          b.from.copy(b.pos)
        }
      },
      /** Flies a drake sent off (`sendOff`) away; gone, unscored, after `DRAKE_CATCH.leaveS`. */
      leave(b: Bomb, dt: number) {
        const slot = b.leaver
        if (!slot) return
        b.leaveAge += dt
        leaveAt(_d, b.leaveFrom, b.leaveX, b.leaveZ, b.leaveAge)
        steer(slot, _d)
        if (b.leaveAge < DRAKE_CATCH.leaveS) return
        slot.gone = true
        b.leaver = null
      },
      /** The bomb's place `t` seconds into its stage past the throw (its trail looks back along it). */
      placeAt(b: Bomb, t: number, out: THREE.Vector3) {
        if (b.stage === 'carried') clawPoint(out, carryAt(out, b.from, b.end, t / DRAKE_CATCH.carryS))
        else if (b.stage === 'dropped') dropAt(out, b.from, b.vel, t)
        else flingAt(out, b.from, b.to, t / DRAKE_CATCH.flingS)
      },
      /** Moves a caught bomb on through its stage past the throw; false once it burst or landed. */
      carry(b: Bomb, dt: number): boolean {
        b.stageAge += dt
        if (b.stage === 'carried') {
          const slot = b.drake
          if (!slot) return true
          const u = b.stageAge / DRAKE_CATCH.carryS
          _prev.copy(b.pos)
          carryAt(_d, b.from, b.end, u)
          steer(slot, _d)
          clawPoint(b.pos, slot.to)
          if (dt > 0) b.vel.subVectors(b.pos, _prev).divideScalar(dt)
          if (u >= 1) fling(b, slot)
          return true
        }
        if (b.stage === 'dropped') {
          dropAt(b.pos, b.from, b.vel, b.stageAge)
          if (!dropBursts(b.pos.y, groundAt(b.pos.x, b.pos.z), b.stageAge)) return true
          creditTo(b.by, () => burst(b))
          return false
        }
        if (b.stageAge >= DRAKE_CATCH.flingS) {
          flingLands(b)
          return false
        }
        flingAt(b.pos, b.from, b.to, b.stageAge / DRAKE_CATCH.flingS)
        return true
      },
      /**
       * Moves `b` to its place this frame. Climbing, it follows the knot it aims at (eased, so a kill in it doesn't jerk the
       * arc); at the top of the climb it picks its landing, beside the rails under the aim. It can be shot once it slows
       * into its aim, within its blast of it, until it lands: on the way up it is a streak out of the crater, so a shot
       * catches it where it takes the enemies with it.
       */
      fly(b: Bomb, dt: number, s: number, levelTime: number) {
        if (b.caught && !b.drake && s < LAVA_BOMB.rise * DRAKE_CATCH.claimBy) claim(b, s)
        if (s < LAVA_BOMB.rise) {
          aimFor(b)
          b.aim.lerp(_aim, 1 - Math.exp(-AIM_FOLLOW * dt))
        } else if (b.drake) {
          bombAt(b.pos, crater, b.aim, b.to, LAVA_BOMB.rise)
          arm(b)
          catchBomb(b, b.drake, levelTime)
          return
        } else if (!b.dropping) {
          b.dropping = true
          if (b.aimed) {
            const rider = distanceAtT(track, rideProgress())
            const landing = bombLanding(track, index, nearestDistance(track, b.aim, rider, rider + AIM_TRACK_SPAN), groundFn, baseY)
            b.to.set(landing.x, landing.y, landing.z)
          }
        }
        bombAt(b.pos, crater, b.aim, b.to, s)
        // The drake swoops to just over where the bomb hangs, arriving as it does.
        if (b.drake) {
          swoopAt(_d, b.from, _p.set(b.aim.x, b.aim.y + DRAKE_CATCH.claw, b.aim.z), (s - b.claimS) / (LAVA_BOMB.rise - b.claimS))
          steer(b.drake, _d)
        }
        if (b.pos.distanceToSquared(b.aim) <= LAVA_BOMB.blastRadius * LAVA_BOMB.blastRadius) arm(b)
      },
      reset() {
        for (const b of bombs) {
          if (b.live) drop(b)
          if (b.leaver) releaseDrake(b.leaver)
          b.leaver = null
        }
        next = 0
      },
      /** Throws every bomb due by `levelTime`, skipping one the clock jumped well past. */
      throwDue(levelTime: number) {
        while (next < spec.at.length && spec.at[next] <= levelTime) {
          if (levelTime - spec.at[next] <= STALE_S) launch(levelTime, spec.caught?.includes(spec.at[next]) ?? false)
          next++
        }
      },
      land(b: Bomb) {
        drop(b)
        getExplosionPool()?.explode(b.to, LAVA_BURST_DEATH_STYLE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, LANDING_TRAUMA, LANDING_TRAUMA_MS)
        sfx().kill(1, 'hiss', placeSound(b.to))
      },
    }
  }, [track, speeds, groundFn, baseY, spec, getThree])

  // The trail embers dim along it; every instance has a colour from the start, so the warm-up compiles the program drawn.
  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    for (let i = 0; i < mesh.instanceMatrix.count; i++) {
      const k = i % (TRAIL + 1)
      mesh.setColorAt(i, _c.setScalar(k === 0 ? 1 : 0.9 - k * 0.12))
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.count = 0
  }, [])

  const clock = useMemo(() => gameClockStep(), [])
  useEffect(() => {
    api.reset()
    return () => api.reset()
  }, [api, runId])
  useEffect(() => {
    const onHit = (e: unknown) => api.drakeHit((e as EnemyHitEvent).id)
    eventBus.on('enemy:hit', onHit)
    return () => eventBus.off('enemy:hit', onHit)
  }, [api])

  useFrame(() => {
    const dt = clock()
    const { phase, timeRemaining } = useGameStore.getState()
    const levelTime = RUN_SECONDS - timeRemaining
    if (phase === 'playing') api.throwDue(levelTime)
    const mesh = meshRef.current
    let n = 0
    for (const b of api.bombs) {
      api.leave(b, dt)
      if (!b.live) continue
      b.age += dt
      const s = b.age / LAVA_BOMB.flightS
      if (b.stage === 'thrown' && s >= 1) {
        api.land(b)
        continue
      }
      if (b.stage === 'thrown') api.fly(b, dt, s, levelTime)
      else if (!api.carry(b, dt)) continue
      if (!mesh) continue
      _q.setFromEuler(_e.set(b.age * 2.3, b.age * 3.1, 0))
      const size = b.stage === 'carried' ? DRAKE_CATCH.carriedSize : LAVA_BOMB.size
      for (let k = 0; k <= TRAIL; k++) {
        if (k > 0 && b.stage === 'thrown') bombAt(_p, api.crater, b.aim, b.to, Math.max(0, s - k * TRAIL_STEP))
        else if (k > 0) api.placeAt(b, Math.max(0, b.stageAge - k * TRAIL_STEP * LAVA_BOMB.flightS), _p)
        _s.setScalar(size * (k === 0 ? 1 : 0.55 - k * 0.06))
        mesh.setMatrixAt(n++, _m.compose(k === 0 ? b.pos : _p, _q, _s))
      }
    }
    if (mesh) {
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <instancedMesh
      ref={meshRef}
      args={[assets.geometry, assets.material, LAVA_BOMB.pool * (TRAIL + 1)]}
      frustumCulled={false}
      userData={{ seeThrough: true }}
    />
  )
}
