import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { ECHO_LISTENER, ECHO_PINGS } from '@/combat/echo.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_DEFEAT_DEATH_STYLE, WYRM_CRYSTAL_DEATH_STYLE, WYRM_DUST_DEATH_STYLE, WYRM_ROCK_DEATH_STYLE } from '@/effects/deathStyles'
import { CAVE_BOUNDS } from '@/levels/environments/biomes/mine/caveShell'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { currentPhase, type WeakPointSpec } from './bossModel'
import { flatForward, frameAnchor, lookSlope } from './bossAim.hot'
import { leadHeading, type LeadHeading } from './bossCycle.hot'
import type { LobFlight } from './bossProjectile.hot'
import { useBossProjectiles, type BossProjectileKind } from './bossProjectiles'
import { MINE_WYRM, WYRM_ROCK } from './bossSpecs'
import {
  SEGMENT_RADIUS, WYRM_CRYSTAL_MAT, WYRM_CRYSTAL_SHUT_GEO, WYRM_CYAN_OPEN_GEO, WYRM_EAR_GEO, WYRM_EAR_MAT, WYRM_HEAD_GEO,
  WYRM_HEART_GEO, WYRM_RIDGE_GEO, WYRM_ROCK_GEO, WYRM_SEGMENT_GEO, WYRM_STONE_MAT, WYRM_VIOLET_OPEN_GEO, flareEars,
} from './wyrmAssets'
import {
  CRYSTAL_SEGMENTS, Stage, WYRM, WYRM_DEFEAT, WYRM_HEADING, WYRM_HEART, WYRM_HUNT, biteBetween, bodyPoint, clampToFrame,
  crystalsShut, earFlare, heartDive, huntAt, lungeReach, pickLungeTarget, rearAmount, segmentGirth, segmentT, sinkDepth,
  swayAt, tailAt, tellBegan, type HuntState,
} from './wyrmMotion.hot'

const N = WYRM.segments
const CRYSTALS = CRYSTAL_SEGMENTS.length
const UP = new THREE.Vector3(0, 1, 0)
/** Its head's reach behind its snout, where the neck meets the first segment. */
const NECK = SEGMENT_RADIUS * 0.9
/** Rocks fall from rest this far over the camera and pass it `drop` under it: `arc` a quarter of the fall starts them still. */
const FALL_HEIGHT = 420
const ROCK_FLIGHT: LobFlight = { flightS: 1.5, arc: (FALL_HEIGHT + 30) / 4, side: 95, drop: 30, overshoot: 0.15, pool: 6 }
/** Where a falling rock leaves the roof: this far ahead of the rider and across. */
const ROCK_AHEAD = 480
const ROCK_ACROSS = 130
const RISE_TRAUMA = [0.45, 900] as const
const BITE_TRAUMA = [0.3, 380] as const
const ROCK_TRAUMA = [0.18, 240] as const
const TELL_DUST_EVERY_S = 0.35
const TELL_RUMBLE = [0.12, 500] as const
/** How fast the body's tail swings to the other side after a dive, seconds. */
const SIDE_TAU = 0.5
const EXIT_SECONDS = WYRM_DEFEAT.sinkS + 0.4

const ROCK: BossProjectileKind = {
  flight: ROCK_FLIGHT,
  score: WYRM_ROCK.score,
  radius: WYRM_ROCK.radius,
  deathStyle: WYRM_ROCK_DEATH_STYLE,
  spin: { x: 1.6, xPerSlot: 0.7, y: 1.2, yPerSlot: 0.5 },
  passTrauma: ROCK_TRAUMA,
}

const _cam = new THREE.Vector3()
const _fwd = new THREE.Vector3()
const _rest = new THREE.Vector3()
const _aim = new THREE.Vector3()
const _head = new THREE.Vector3()
const _look = new THREE.Vector3()
const _face = new THREE.Vector3()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _d = new THREE.Vector3()
const _p = new THREE.Vector3()
const _prev = new THREE.Vector3()
const _tan = new THREE.Vector3()
const _s = new THREE.Vector3()
const _up = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _m = new THREE.Matrix4()

function burst(at: THREE.Vector3, style = WYRM_DUST_DEATH_STYLE, trauma?: readonly [number, number]) {
  getExplosionPool()?.explode(at, style)
  if (trauma) eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
}

/** New instance matrices drawn, and its bounds recomputed from them (the boss check measures its width by them). */
function refreshInstances(mesh: THREE.InstancedMesh | null) {
  if (!mesh) return
  mesh.instanceMatrix.needsUpdate = true
  mesh.boundingBox = null
  mesh.boundingSphere = null
}

/**
 * Haunted Mine finale, first phase (#1337): a blind rock worm bursts out of the cavern floor as the helix starts and arcs
 * over the track in the rider's frame. It hunts by sound: each hunt it rears, its ear crystals flare and turn to the
 * newest echo it heard (`ECHO_LISTENER` pings every shot while it fights) and strikes there, clamped to the frame; with
 * none for 3 s it strikes at the car. Its four back crystals shut each time it dives. Once they are broken it dives,
 * resurfaces jaws open on its crystal heart and the roof rains rocks until it falls. Every bite shakes rocks loose.
 */
export default function MineWyrm(props: BossProps) {
  const { id, groundFn, active } = props
  const camera = useThree((s) => s.camera)
  const segRef = useRef<THREE.InstancedMesh>(null)
  const ridgeRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.Group>(null)
  const rocks = useBossProjectiles(id, ROCK)

  const sim = useMemo(
    () => ({
      placed: false,
      heading: { x: 0, z: -1, rate: 0, lastX: 0, lastZ: -1 } as LeadHeading,
      hunt: { stage: Stage.Idle, k: 0, cycle: -1 } as HuntState,
      prev: { stage: Stage.Idle, k: 0, cycle: -1 } as HuntState,
      toEcho: false,
      target: new THREE.Vector3(),
      heardSerial: 0,
      heardAt: -Infinity,
      side: 1,
      sideNow: 1,
      throws: 0,
      heartAt: -1,
      nextVolley: 0,
      bursts: 0,
      tell: 0,
      nextDust: 0,
      launcher: new THREE.Object3D(),
      /** Its head and crystals' world places last frame: echoes off these are its own. */
      self: Array.from({ length: CRYSTALS + 1 }, () => new THREE.Vector3(0, -1e6, 0)),
    }),
    [],
  )

  // It listens only while it is in the fight; a Retry or the end of the run stops it.
  useEffect(() => () => {
    ECHO_LISTENER.live = false
    flareEars(0)
  }, [active])

  const throwRock = useCallback(
    (side: 1 | -1) => {
      if (sim.throws >= WYRM_ROCK.max) return
      const h = sim.heading
      const across = side * ROCK_ACROSS
      sim.launcher.position.set(_cam.x + h.x * ROCK_AHEAD - h.z * across, _cam.y + FALL_HEIGHT, _cam.z + h.z * ROCK_AHEAD + h.x * across)
      sim.launcher.updateMatrixWorld()
      if (rocks.launch(sim.launcher, side)) sim.throws++
    },
    [sim, rocks],
  )

  // The tell: grit raining from the roof ahead and the rock rumbling.
  const tell = useCallback(
    (dt: number) => {
      sim.tell += dt
      if (sim.tell < sim.nextDust) return
      const k = Math.round(sim.nextDust / TELL_DUST_EVERY_S)
      sim.nextDust += TELL_DUST_EVERY_S
      camera.getWorldPosition(_cam)
      flatForward(camera, _fwd)
      _p.copy(_cam).addScaledVector(_fwd, 700 + Math.sin(k * 2.3) * 200)
      _p.x += Math.cos(k * 1.7) * 260
      _p.y += 300
      burst(_p, WYRM_DUST_DEATH_STYLE, k % 2 === 0 ? TELL_RUMBLE : undefined)
    },
    [sim, camera],
  )

  const move = useCallback(
    ({ root, parts, state, dt, age, sinceDefeat, retract }: BossFrame) => {
      const fighting = sinceDefeat < 0
      ECHO_LISTENER.live = fighting
      camera.getWorldPosition(_cam)
      const slope = lookSlope(camera.getWorldDirection(_fwd))
      flatForward(camera, _fwd)
      leadHeading(sim.heading, _fwd.x, _fwd.z, dt, !sim.placed, WYRM_HEADING)
      const h = sim.heading

      sim.prev.stage = sim.hunt.stage
      sim.prev.k = sim.hunt.k
      sim.prev.cycle = sim.hunt.cycle
      if (fighting) huntAt(sim.hunt, age)
      else sim.hunt.stage = Stage.Idle
      const hunt = sim.hunt

      if (currentPhase(state) >= 1 && sim.heartAt < 0) {
        sim.heartAt = age
        sim.nextVolley = age + WYRM_HEART.diveS
      }
      const sinceHeart = sim.heartAt < 0 ? -1 : age - sim.heartAt
      const diving = heartDive(sinceHeart)

      // It fights back (#1059): its back crystals sink shut through each dive, its heart too.
      const shut = fighting && crystalsShut(hunt)
      for (let i = 0; i < CRYSTALS; i++) retract(`crystal-${i}`, shut)
      retract('heart', fighting && (shut || diving > 0))

      // What it hears: the newest echo off something other than itself.
      const now = gameTime()
      if (ECHO_PINGS.serial !== sim.heardSerial) {
        sim.heardSerial = ECHO_PINGS.serial
        if (pickLungeTarget(ECHO_PINGS.list, now, sim.self, _aim)) sim.heardAt = age
      }
      if (fighting && tellBegan(sim.prev, hunt)) sim.toEcho = pickLungeTarget(ECHO_PINGS.list, now, sim.self, sim.target)

      // Where it holds, and where it strikes: the echo it latched, or the car; both kept in the rider's frame.
      frameAnchor(_rest, _cam, h, WYRM.ahead, swayAt(age), WYRM, groundFn, slope)
      CAVE_BOUNDS.shell?.pullIn(_rest)
      _aim.copy(sim.toEcho ? sim.target : _cam)
      clampToFrame(_aim, _cam, h)
      CAVE_BOUNDS.shell?.pullIn(_aim)

      const rear = rearAmount(hunt)
      _head.lerpVectors(_rest, _aim, lungeReach(hunt))
      _head.y += rear * WYRM_HUNT.rear - sinkDepth(age, hunt, sinceDefeat, diving)
      if (!sim.placed) root.position.copy(_head)
      else root.position.lerp(_head, 1 - Math.exp(-dt / WYRM.followTau))
      root.rotation.set(0, 0, 0)
      root.updateMatrixWorld()

      // Its head turns to the sound through the tell and the strike, else to the rider; rearing, it looks up over it.
      const hunting = hunt.stage === Stage.Tell || hunt.stage === Stage.Lunge || hunt.stage === Stage.Hold
      _look.copy(hunting ? _aim : _cam)
      _look.y += rear * 400
      const head = headRef.current
      if (head) {
        head.lookAt(_look)
        _face.set(0, 0, 1).applyQuaternion(head.quaternion)
      }
      flareEars(fighting ? earFlare(hunt, age - sim.heardAt) : 0)

      // Its body: a curve from its tail in the rock, out on one side ahead, up and over to behind its head.
      if (hunt.stage === Stage.Dive && hunt.k >= 0.5 && sim.prev.k < 0.5) sim.side = -sim.side
      sim.sideNow += (sim.side - sim.sideNow) * (1 - Math.exp(-dt / SIDE_TAU))
      tailAt(_a, _cam, h, sim.sideNow, groundFn)
      _d.copy(root.position).addScaledVector(_face, -NECK)
      _c.copy(_d).addScaledVector(_face, -420)
      _c.y += 60
      _b.copy(_a)
      _b.y += Math.max(320, (_d.y - _a.y) * 0.95)
      const seg = segRef.current
      const ridge = ridgeRef.current
      _prev.copy(_d)
      let crystal = 0
      for (let i = 0; i < N; i++) {
        bodyPoint(_p, _tan, _a, _b, _c, _d, segmentT(i))
        if (_tan.lengthSq() < 1e-6) _tan.copy(_face)
        _m.lookAt(_tan.add(_p), _p, UP)
        _q.setFromRotationMatrix(_m)
        const g = segmentGirth(i)
        _s.set(g, g, Math.max(g, _prev.distanceTo(_p) / (WYRM.segment * 0.95)))
        _prev.copy(_p)
        _p.sub(root.position)
        _m.compose(_p, _q, _s)
        seg?.setMatrixAt(i, _m)
        ridge?.setMatrixAt(i, _m)
        if (crystal < CRYSTALS && CRYSTAL_SEGMENTS[crystal] === i) {
          const part = parts.get(`crystal-${crystal}`)
          if (part) {
            _up.set(0, 1, 0).applyQuaternion(_q)
            part.position.copy(_p).addScaledVector(_up, SEGMENT_RADIUS * g * 0.95)
            part.quaternion.copy(_q)
            sim.self[crystal + 1].copy(part.position).add(root.position)
          }
          crystal++
        }
      }
      refreshInstances(seg)
      refreshInstances(ridge)
      sim.self[0].copy(root.position)
      const heart = parts.get('heart')
      if (heart && head) {
        heart.position.copy(_face).multiplyScalar(SEGMENT_RADIUS * 1.2)
        heart.position.y -= SEGMENT_RADIUS * 0.15
        heart.quaternion.copy(head.quaternion)
      }

      if (!sim.placed) {
        sim.placed = true
        burst(_p.copy(_rest).setY(groundFn(_rest.x, _rest.z) + 60), WYRM_DUST_DEATH_STYLE, RISE_TRAUMA)
      }

      if (fighting) {
        // Each bite jolts the cavern and shakes a rock loose either side of the car; a dive throws up grit.
        if (biteBetween(sim.prev, hunt)) {
          burst(_p.copy(root.position), WYRM_DUST_DEATH_STYLE, BITE_TRAUMA)
          throwRock(1)
          throwRock(-1)
        }
        if (hunt.stage === Stage.Dive && sim.prev.stage !== Stage.Dive) burst(_p.copy(root.position))
        // Its last stand: the roof rains a rock every `volleyEvery` s.
        if (sinceHeart >= WYRM_HEART.diveS && age >= sim.nextVolley) {
          sim.nextVolley = age + WYRM_HEART.volleyEvery
          throwRock(sim.throws % 2 === 0 ? 1 : -1)
        }
      } else if (sim.bursts < WYRM_DEFEAT.bursts && sinceDefeat >= sim.bursts * WYRM_DEFEAT.burstEvery) {
        // Defeat: its crystals burst one by one down its back as it sinks away into the rock.
        const at = sim.self[1 + (sim.bursts % CRYSTALS)]
        burst(_p.copy(at), sim.bursts === 0 ? WYRM_DUST_DEATH_STYLE : WYRM_CRYSTAL_DEATH_STYLE)
        sim.bursts++
      }

      rocks.step(dt, camera)
    },
    [camera, groundFn, sim, rocks, throwRock],
  )

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    if (w.id === 'heart') return exposed ? <mesh geometry={WYRM_HEART_GEO} material={WYRM_CRYSTAL_MAT} /> : null
    if (!exposed) return <mesh geometry={WYRM_CRYSTAL_SHUT_GEO} material={WYRM_STONE_MAT} />
    return <mesh geometry={w.id.endsWith('1') || w.id.endsWith('3') ? WYRM_VIOLET_OPEN_GEO : WYRM_CYAN_OPEN_GEO} material={WYRM_CRYSTAL_MAT} />
  }, [])

  const body = (
    <>
      <instancedMesh ref={segRef} args={[WYRM_SEGMENT_GEO, WYRM_STONE_MAT, N]} frustumCulled={false} />
      <instancedMesh ref={ridgeRef} args={[WYRM_RIDGE_GEO, WYRM_CRYSTAL_MAT, N]} frustumCulled={false} />
      <group ref={headRef}>
        <mesh geometry={WYRM_HEAD_GEO} material={WYRM_STONE_MAT} />
        <mesh geometry={WYRM_EAR_GEO} material={WYRM_EAR_MAT} />
      </group>
    </>
  )

  return (
    <BossBase
      {...props}
      spec={MINE_WYRM}
      move={move}
      tell={tell}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={EXIT_SECONDS}
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
      deathStyle={WYRM_CRYSTAL_DEATH_STYLE}
    >
      <instancedMesh ref={rocks.ref} args={[WYRM_ROCK_GEO, WYRM_STONE_MAT, ROCK_FLIGHT.pool]} visible={active} frustumCulled={false} count={0} />
    </BossBase>
  )
}
