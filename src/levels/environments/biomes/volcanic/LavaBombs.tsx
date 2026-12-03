import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getCollisionTargets, isEnemyTarget, processHit, registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { gameClockStep } from '@/core/gameClock'
import { LAVA_BOMB_AIRBURST_DEATH_STYLE, LAVA_BURST_DEATH_STYLE } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { RUN_SECONDS } from '@/levels/pacing'
import { airburstBonus } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { isE2E, runTally } from '@/testing/e2eState'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { rideProgress } from '@/track/rideProgress.hot'
import type { LevelConfig } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import { buildTrackIndex } from '../../shared/trackClearance'
import { LAVA_BOMB, aimAt, airburstLabel, bombAt, bombLanding, coneSurfaceY, craterMouth, inBlast, landingDistance, nearestDistance } from './lavaBomb'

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

/** A crust of dark rock split by glowing cracks: per-vertex colours over HDR, so Bloom lifts the cracks. */
function buildBombGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 1)
  const pos = geometry.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    // A crack wherever a band of a fixed wave crosses the surface: deterministic, no rng.
    const crack = Math.abs(Math.sin(pos.getX(i) * 5.1 + pos.getY(i) * 3.7) + Math.sin(pos.getZ(i) * 4.3)) < 0.55
    const [r, g, b] = crack ? [3.2, 1.3, 0.25] : [0.45, 0.12, 0.05]
    colors.set([r, g, b], i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

interface Props {
  spec: NonNullable<LevelConfig['lavaBombs']>
  track: ArcTable
  speeds: RideSpeeds
  groundFn: HeightFunction
  /** The volcano's base height (its crater is `VOLCANO.height` above it). */
  baseY: number
}

/**
 * Level 5's lava bombs (#1377, `lavaBomb.ts`): at each of `spec.at`'s level seconds the crater throws one into the thickest
 * knot of enemies ahead of the rider, where it hangs before dropping beside the rails. Each is a `prop` collision target from its hang to its landing (the e2e player counts it as shootable); shot,
 * it airbursts, killing every enemy in `LAVA_BOMB.blastRadius` with an "Airburst ×N!" bonus; unshot, it lands in a splash
 * of lava with a thump. One InstancedMesh draws the bombs and their ember trails.
 */
export default function LavaBombs({ spec, track, speeds, groundFn, baseY }: Props) {
  const runId = useGameStore((s) => s.runId)
  const getThree = useThree((s) => s.get)
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const assets = useMemo(
    () => ({ geometry: buildBombGeometry(), material: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) }),
    [],
  )
  useEffect(() => () => {
    assets.geometry.dispose()
    assets.material.dispose()
  }, [assets])

  const api = useMemo(() => {
    const profile = rideProfile(track, speeds, RUN_SECONDS)
    const index = buildTrackIndex(track)
    const crater = craterMouth(baseY)
    const bombs = Array.from({ length: LAVA_BOMB.pool }, (_, i): Bomb => ({
      id: `lava-bomb:${i}`, live: false, armed: false, aimed: false, dropping: false, age: 0, aim: new THREE.Vector3(), to: new THREE.Vector3(), pos: new THREE.Vector3(),
    }))
    let next = 0

    const drop = (b: Bomb) => {
      b.live = false
      unregisterCollisionTarget(b.id)
    }

    /** The popup over the burst, as `LevelScene`'s KillProjector places a kill's. */
    const popup = (at: THREE.Vector3, kills: number, bonus: number, multiplier: number) => {
      const { camera, size } = getThree()
      _ndc.copy(at).project(camera)
      eventBus.emit('score-popup:screen', {
        screenX: ((_ndc.x + 1) / 2) * size.width,
        screenY: ((1 - _ndc.y) / 2) * size.height,
        multiplier,
        score: Math.round(bonus * multiplier),
        label: airburstLabel(kills),
        big: true,
      })
    }

    const burst = (b: Bomb) => {
      if (!b.live) return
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
      if (kills > 0) popup(b.pos, kills, bonus, store.combo.multiplier)
      getExplosionPool()?.explode(b.pos, LAVA_BOMB_AIRBURST_DEATH_STYLE)
      sfx().fireworkPop()
      sfx().kill(1, 'crunch', placeSound(b.pos))
      if (isE2E) runTally.airbursts.push(kills)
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
      _aim.y = Math.max(_aim.y, groundFn(_aim.x, _aim.z) + AIM_MIN_HEIGHT, baseY + coneSurfaceY(_aim.x, _aim.z) + AIM_MIN_HEIGHT)
    }

    const launch = (levelTime: number) => {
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
      sfx().fireworkWhistle(LAVA_BOMB.flightS / 2, useGameStore.getState().timeScale)
    }

    return {
      bombs,
      crater,
      drop,
      /**
       * Moves `b` to its place this frame. Climbing, it follows the knot it aims at (eased, so a kill in it doesn't jerk the
       * arc); at the top of the climb it picks its landing, beside the rails under the aim. It can be shot once it slows
       * into its aim, within its blast of it, until it lands: on the way up it is a streak out of the crater, so a shot
       * catches it where it takes the enemies with it.
       */
      fly(b: Bomb, dt: number, s: number) {
        if (s < LAVA_BOMB.rise) {
          aimFor(b)
          b.aim.lerp(_aim, 1 - Math.exp(-AIM_FOLLOW * dt))
        } else if (!b.dropping) {
          b.dropping = true
          if (b.aimed) {
            const rider = distanceAtT(track, rideProgress())
            const landing = bombLanding(track, index, nearestDistance(track, b.aim, rider, rider + AIM_TRACK_SPAN), groundFn, baseY)
            b.to.set(landing.x, landing.y, landing.z)
          }
        }
        bombAt(b.pos, crater, b.aim, b.to, s)
        if (b.armed || b.pos.distanceToSquared(b.aim) > LAVA_BOMB.blastRadius * LAVA_BOMB.blastRadius) return
        b.armed = true
        registerCollisionTarget({
          id: b.id,
          kind: 'prop',
          getPosition: () => b.pos,
          radiusSq: LAVA_BOMB.hitRadius * LAVA_BOMB.hitRadius,
          onHit: () => burst(b),
        })
      },
      reset() {
        for (const b of bombs) if (b.live) drop(b)
        next = 0
      },
      /** Throws every bomb due by `levelTime`, skipping one the clock jumped well past. */
      throwDue(levelTime: number) {
        while (next < spec.at.length && spec.at[next] <= levelTime) {
          if (levelTime - spec.at[next] <= STALE_S) launch(levelTime)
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

  useFrame(() => {
    const dt = clock()
    const { phase, timeRemaining } = useGameStore.getState()
    if (phase === 'playing') api.throwDue(RUN_SECONDS - timeRemaining)
    const mesh = meshRef.current
    let n = 0
    for (const b of api.bombs) {
      if (!b.live) continue
      b.age += dt
      const s = b.age / LAVA_BOMB.flightS
      if (s >= 1) {
        api.land(b)
        continue
      }
      api.fly(b, dt, s)
      if (!mesh) continue
      _q.setFromEuler(_e.set(b.age * 2.3, b.age * 3.1, 0))
      for (let k = 0; k <= TRAIL; k++) {
        if (k > 0) bombAt(_p, api.crater, b.aim, b.to, Math.max(0, s - k * TRAIL_STEP))
        _s.setScalar(LAVA_BOMB.size * (k === 0 ? 1 : 0.55 - k * 0.06))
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
