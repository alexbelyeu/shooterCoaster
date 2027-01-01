import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { eventBus } from '@/core/EventBus'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { GUARDIAN_BREAK_DEATH_STYLE, GUARDIAN_DUST_CLOUD_DEATH_STYLE, type DeathStyle } from '@/effects/deathStyles'
import { encore } from '@/levels/environments/biomes/sky/encore'
import {
  ROC_BOLT_DEATH_STYLE,
  ROC_PART_DEATH_STYLE,
  ROC_THUNDER_DEATH_STYLE,
} from '@/effects/worldDeathStyles/sky'
import { BOSS_PROJECTILE_PREFIX, e2eBoss, e2eWriters, isE2E, levelStepped } from '@/testing/e2eState'
import { indexAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { breakSpanAt, breakableSpansOnShow } from '@/track/trackBreaks.hot'
import { STORM_FLASH_EVENT } from '@/ui/hud/SnowSplat'
import { haul, resetHauls } from '@/levels/environments/biomes/sky/hauledIslands.hot'
import { carriedIsland, putIslandsBack, takeIsland } from '@/levels/environments/biomes/sky/islandCarries'
import type { Island } from '@/levels/environments/biomes/sky/skyLayout'
import { createRng } from '@/utils/rng'
import { shake } from './groundBurst'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { weakPointHp, type WeakPointSpec } from './bossModel'
import type { WaveRelease } from '@/entities/spawning/waveRelease'
import { ROC_BOLT, ROC_LAYOUT, STORM_ROC } from './bossSpecs'
import { ROC_LAUNCH, SLIPSTREAM } from './rocLaunch'
import {
  ROC_ARCS, ROC_ARC_GEO, ROC_ARC_SEGMENTS, ROC_BODY_GEO, ROC_BOLT_GEO, ROC_CHEST_GEM_GEO, ROC_TAIL_GLOW_GEO, ROC_GEM_MAT,
  ROC_GEM_SHUT_MAT, ROC_GLOW_MAT, ROC_MAT, ROC_ROCK_GEO, ROC_ROCK_MAT, ROC_WING_GEM_GEO, ROC_WING_GEO,
} from './stormRocAssets'
import { flatForward, lookSlope, followHeading } from './bossAim.hot'
import { aimPoint } from './bossProjectile.hot'
import { smooth } from './bossCycle.hot'
import {
  ROC, ROC_CARRY, ROC_FALL, ROC_THROW, boltAt, carryAt, chestOpen, flyManoeuvre, followCourse, landingIndex, lanternsShut, passedCamera, pressSeconds, rocHarm,
  spanLandingIndex, islandGrabAt, rockAt, rockFallSeconds, rocAnchor, rocPose, type CarryState, type Course, type Manoeuvre, type NightHold, type RocPose,
  ROCK_KEEL, ROC_NIGHT, nightHold, rockGlow,
} from './stormRocMotion.hot'

/** Where a bolt is aimed: passed whole, `ROC_THROW` would ship as an object (#3328). */
const THROW_AIM = { side: ROC_THROW.side, drop: ROC_THROW.drop }
/** Its sails' shudder: each wing's pitch per unit of `RocPose.flap`. */
const SAIL_SHUDDER = 0.14
/** Ball lightning leaves its core this far in front of it. */
const BOLT_FROM = new THREE.Vector3(0, ROC_LAYOUT.chestGem[1], ROC_LAYOUT.chestGem[2] + 110)

/** Camera trauma as a ball lightning goes past or a gust's lightning strikes, as it swoops back and at its thunderclap: [amount, seconds]. */
const BOLT_TRAUMA = [0.25, 0.3] as const
const SWOOP_TRAUMA = [0.35, 0.5] as const
const THUNDER_TRAUMA = [0.6, 0.7] as const
const SMASH_TRAUMA = [0.55, 0.6] as const
/** A rock's middle under its turf, in its radii (`islandGeometry`'s keel is ~0.93 deep). */
const ROCK_MID = 0.4

const _fwd = new THREE.Vector3()
const _cam = new THREE.Vector3()
const _anchor = new THREE.Vector3()
const _right = new THREE.Vector3()
const _up = new THREE.Vector3()
const _to = new THREE.Vector3()
const _at = new THREE.Vector3()
const _a = new THREE.Vector3()
const _tipR = new THREE.Vector3()
const _tipL = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _s = new THREE.Vector3()
const _yAxis = new THREE.Vector3(0, 1, 0)
const _pose: RocPose = { dy: 0, pitch: 0, roll: 0, yaw: 0, flap: 0, fold: 0, drop: 0 }
const _hold: NightHold = { radius: ROC_CARRY.rockRadius, front: 0, over: 0 }
const _carry: CarryState = { stage: 'none', k: 0, n: 0 }
const TIP = new THREE.Vector3(...ROC_LAYOUT.wingTip)
const TALON = new THREE.Vector3(ROC_CARRY.talon[0], ROC_CARRY.talon[1], ROC_CARRY.talon[2])
const CORE = new THREE.Vector3(...ROC_LAYOUT.chestGem)
const LAUNCH = { at: new THREE.Vector3() } satisfies WaveRelease

function burst(at: THREE.Vector3, style: DeathStyle) {
  getExplosionPool()?.explode(at, style)
}

function launch(root: THREE.Group, event: string, from: readonly number[]) {
  root.localToWorld(LAUNCH.at.fromArray(from))
  eventBus.emit(event, LAUNCH)
}

interface Bolt {
  id: string
  live: boolean
  age: number
  prevS: number
  seed: number
  /** Passes the camera on its right (+1) or left (−1). */
  side: 1 | -1
  from: THREE.Vector3
  pos: THREE.Vector3
}

function flash(side: -1 | 0 | 1, trauma: readonly [number, number]) {
  eventBus.emit(STORM_FLASH_EVENT, side)
  shake(trauma)
}

function dropBolt(b: Bolt) {
  b.live = false
  unregisterCollisionTarget(b.id)
}

/** The lightning's jitter: seeded with the boss's age while a test steps the level, so its held frames draw the same arcs (#2865). */
// eslint-disable-next-line sc/no-math-random -- cosmetic: it crackles afresh every frame
let crackle: () => number = Math.random

/** Lays `ROC_ARC_SEGMENTS` jittered segments of arc `k` from `a` to `b` (root frame), arched up over its head, into `mesh` from instance `k × segments`. */
function layArc(mesh: THREE.InstancedMesh, k: number, a: THREE.Vector3, b: THREE.Vector3, width = 5) {
  const n = ROC_ARC_SEGMENTS
  _at.copy(a)
  for (let i = 1; i <= n; i++) {
    const s = i / n
    _to.lerpVectors(a, b, s)
    _to.y += 150 * Math.sin(Math.PI * s)
    if (i < n) _to.set(_to.x + (crackle() - 0.5) * 50, _to.y + (crackle() - 0.5) * 50, _to.z + (crackle() - 0.5) * 40)
    _s.subVectors(_to, _at)
    const len = _s.length()
    _q.setFromUnitVectors(_yAxis, _s.divideScalar(Math.max(len, 1e-3)))
    _fwd.lerpVectors(_at, _to, 0.5)
    mesh.setMatrixAt(k * n + i - 1, _m.compose(_fwd, _q, _s.set(width, len, width)))
    _at.copy(_to)
  }
}

const renderWeakPoint = (w: WeakPointSpec, exposed: boolean) => (
  <mesh geometry={w.id === 'chest-gem' ? ROC_CHEST_GEM_GEO : ROC_WING_GEM_GEO} material={exposed ? ROC_GEM_MAT : ROC_GEM_SHUT_MAT} />
)

/**
 * Sky Harbour's finale, the Kite Fortress (#1755, in the Storm Roc's place, #1174): the kite raiders' mothership rises out
 * of the cloud sea ahead on its anchor chains and rides the storm in the rider's frame, its sails shuddering in the gusts,
 * thrown wide by them and swooping back low across the rails (#2361), throwing ball lightning from its storm core, three
 * at once as its lanterns shut. Shoot the storm lanterns on its wing sails, lit one at a time while its sails hold steady. Then
 * its crane claws carry rocks (#1402): it climbs, tears one off the islands below, hangs belly-on over the track ahead with it,
 * climbs again and drops it on the rails: shoot it apart as it falls or it smashes onto the track. Its core is open all
 * through, but while the rock falls; by night the rock hides it until it is shot apart or the fortress presses the car (`ROC_NIGHT`).
 * As it fights it hauls the harbour's islands over the rails (`hauledIslands.hot.ts`, #2565). Struck down, it lets go of them, its wing sails fold and it falls through the clouds, which spring open under it.
 */
export default function StormRoc(props: BossProps) {
  const { id, active, groundFn, track } = props
  const wingR = useRef<THREE.Group>(null)
  const wingL = useRef<THREE.Group>(null)
  const arcs = useRef<THREE.InstancedMesh>(null)
  const bolts = useRef<THREE.InstancedMesh>(null)
  const rockMesh = useRef<THREE.Mesh>(null)
  // Mounted once a run: the islands its last run carried off are back, and no raider flies in a slipstream left live by a run quit mid-fight.
  useEffect(() => {
    putIslandsBack()
    resetHauls()
    SLIPSTREAM.live = false
  }, [])

  const fight = useMemo(() => {
    let placed = false
    const heading = { x: 0, z: -1 }
    /** The camera's pitch it hangs at (`lookSlope`), eased like its heading so a camera shake doesn't shake it. */
    let slope = 0
    const flight: Manoeuvre = { move: 'hang', u: 0, dir: 1, lantern: 1, missed: false }
    const course: Course = { x: 0, y: 0, ahead: ROC.ahead, roll: 0, yaw: 0, pitch: 0, gem: 0 }
    let wasMove = flight.move
    let nextThrow = 2
    let throws = 0
    let nextSide: 1 | -1 = 1
    let fallFrom = 0
    let thundered = false
    /** Its age when it next sends where its hangar is, for the fight's kite raiders to launch from (#1796). */
    let nextLaunch = 0
    const rockId = `${BOSS_PROJECTILE_PREFIX}${id}:rock`
    /** The rock is in its claws (grabbed or held). */
    let rockHeld = false
    /** The island this carry tore off the skyline (#1531), none past the last. */
    let isle: Island | undefined
    /** Its age when this carry's grab started: the rock turns from its island's yaw from then. */
    let grabbedAt = 0
    let rockFalling = false
    /** It is a target: falling, or by night held before its core. */
    let rockShootable = false
    /** Shots left in it. */
    let rockHp = 1
    /** By night, the last carry whose rock was shot out of its hold; -1 before any. */
    let brokenCarry = -1
    /** The rock's fall so far, 0 → 1, over `fallS` s. */
    let fallen = 0
    let fallS = 1
    const rockFrom = new THREE.Vector3()
    const rockTo = new THREE.Vector3()
    /** The track sample the rock falls onto. */
    let toIndex = 0
    /** Its turf's middle (the mesh's origin), and the middle of the whole rock (its target). */
    const rockPos = new THREE.Vector3()
    const rockMid = new THREE.Vector3()
    /** Its size, kept as it was let go. */
    let rockRadius: number = ROC_CARRY.rockRadius
    const pool = Array.from({ length: ROC_THROW.pool }, (_, i): Bolt => ({
      id: `${BOSS_PROJECTILE_PREFIX}${id}:${i}`,
      live: false,
      age: 0,
      prevS: 0,
      seed: i * 1.7,
      side: 1,
      from: new THREE.Vector3(),
      pos: new THREE.Vector3(),
    }))

    const layBolts = () => {
      const mesh = bolts.current
      if (!mesh) return
      let n = 0
      for (let i = 0; i < pool.length; i++) {
        const b = pool[i]
        if (!b.live) continue
        _q.setFromEuler(_e.set(b.age * 7, b.age * 5 + i, 0))
        mesh.setMatrixAt(n++, _m.compose(b.pos, _q, _s.setScalar(0.85 + 0.3 * crackle())))
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    }

    const shootBolt = (b: Bolt) => {
      if (!b.live) return
      dropBolt(b)
      // A normal kill with no pop: it bursts on the hit.
      scoreKill(ROC_BOLT.score)
      emitKill(b.pos.clone(), ROC_BOLT.score, ROC_BOLT_DEATH_STYLE)
      layBolts()
    }

    /** False with the whole pool in the air. */
    const throwBolt = (from: THREE.Vector3): boolean => {
      const b = pool.find((s) => !s.live)
      if (!b) return false
      b.from.copy(from)
      b.pos.copy(from)
      b.live = true
      b.age = b.prevS = 0
      b.side = nextSide
      nextSide = -nextSide as 1 | -1
      registerCollisionTarget({
        id: b.id,
        drawnBy: () => bolts.current,
        getPosition: () => b.pos,
        radiusSq: ROC_BOLT.radius * ROC_BOLT.radius,
        onHit: () => shootBolt(b),
      })
      return true
    }

    /** Capped at `ROC_BOLT.max`, the kills the server's score limits allow (`api/_lib/levelLimits.ts`). */
    const loose = (root: THREE.Group, x = 0) => {
      if (throws >= ROC_BOLT.max) return
      if (throwBolt(root.localToWorld(_a.copy(BOLT_FROM).setX(x)))) throws += 1
    }

    /** The rock is gone: shot apart in the air (or by night as it is held), or smashed onto the rails (`landed`). */
    const endRock = (landed: boolean) => {
      if (!rockShootable) return
      if (rockHeld) brokenCarry = _carry.n
      rockHeld = rockFalling = rockShootable = false
      unregisterCollisionTarget(rockId)
      // Shot apart, it pays nothing: its points are its lanterns and core, and shooting the rock saves the rails.
      burst(landed ? rockTo : rockMid, GUARDIAN_BREAK_DEATH_STYLE)
      if (!landed) return
      burst(rockTo, GUARDIAN_DUST_CLOUD_DEATH_STYLE)
      shake(SMASH_TRAUMA)
      // On a breakable span the rails there are gone: the car jumps the break (#1498).
      breakSpanAt(track.t[toIndex])
    }

    const hitRock = () => {
      if (--rockHp <= 0) endRock(false)
      else burst(rockMid, GUARDIAN_DUST_CLOUD_DEATH_STYLE)
    }

    /** Makes it a target that breaks at `hits` shots. */
    const openRock = (hits: number) => {
      if (rockShootable) return
      rockHp = hits
      rockShootable = true
      registerCollisionTarget({
        id: rockId,
        drawnBy: () => rockMesh.current,
        getPosition: () => rockMid,
        get radiusSq() {
          return rockRadius * rockRadius
        },
        onHit: hitRock,
      })
    }

    /** Lets the rock go where it is now, to fall onto the rails ahead of the car. */
    const dropRock = () => {
      const car = indexAtT(track, rideProgress())
      const aimed = spanLandingIndex(track, car, breakableSpansOnShow())
      const i = aimed >= 0 ? aimed : landingIndex(track, car, rockPos.x, rockPos.z)
      rockTo.set(track.x[i], track.y[i] + ROCK_KEEL, track.z[i])
      toIndex = i
      rockFrom.copy(rockPos)
      fallen = 0
      fallS = rockFallSeconds(rockFrom.y - rockTo.y)
      rockFalling = true
      openRock(1)
      // Let go of whole by night, it still falls to one shot.
      rockHp = 1
    }

    const move = (frame: BossFrame) => {
      const { root, camera, retract, state, dt, age, sinceDefeat, night } = frame
      frame.harm = rocHarm(age)
      if (levelStepped()) crackle = createRng(Math.round(age * 1000))
      const fighting = sinceDefeat < 0
      if (fighting) flyManoeuvre(flight, dt, weakPointHp(state, 'wing-gem-r') > 0, weakPointHp(state, 'wing-gem-l') > 0)
      // Its gusts and ball lightning are its lanterns' phase; then it carries rocks.
      const wings = flight.move !== 'carry'
      carryAt(_carry, fighting && !wings ? flight.u : -1)
      if (fighting) followCourse(course, flight, age, ROC_LAYOUT.wingGem[0], dt, !placed)
      rocPose(_pose, age, course, flight, sinceDefeat)
      // It fights back (#1059): its lanterns shut in a gust (one it outlasted stays lit), then its core while the rock it let go falls.
      const shut = fighting && (wings ? lanternsShut(flight, age) : !chestOpen(_carry, rockHeld || rockFalling, night, pressSeconds(flight, age) >= 0))
      retract('wing-gem-r', shut || flight.lantern < 0)
      retract('wing-gem-l', shut || flight.lantern > 0)
      retract('chest-gem', shut)

      const look = lookSlope(camera.getWorldDirection(_fwd))
      slope += (look - slope) * (placed ? 1 - Math.exp(-dt / ROC.headingTau) : 1)
      flatForward(camera, _fwd)
      followHeading(heading, _fwd.x, _fwd.z, dt, !placed, ROC.headingTau)
      camera.getWorldPosition(_cam)
      const view = camera.projectionMatrix.elements
      rocAnchor(_anchor, _cam, heading, course, 1 / view[0], 1 / view[5], groundFn, slope)
      _anchor.y += _pose.dy

      root.position.copy(_anchor)
      SLIPSTREAM.at.lerp(_anchor, placed ? 1 - Math.exp(-dt / ROC_LAUNCH.slipTau) : 1)
      SLIPSTREAM.live = fighting
      root.rotation.order = 'YXZ'
      placed = true
      if (fighting) {
        fallFrom = root.position.y
      } else {
        haul(3, _cam.x, gameTime())
        const aside = ROC_FALL.aside * sinceDefeat
        root.position.x -= heading.z * aside
        root.position.z += heading.x * aside
        root.position.y = fallFrom - _pose.drop
      }
      // Its face (+z) at the rider. Its sails shudder about their middle spar, where the lanterns hang, so a lantern stays
      // on its sail; they fold back only once it is struck down.
      root.rotation.set(_pose.pitch, Math.atan2(-heading.x, -heading.z) + _pose.yaw, _pose.roll)
      wingR.current?.rotation.set(SAIL_SHUDDER * _pose.flap, _pose.fold, 0)
      wingL.current?.rotation.set(SAIL_SHUDDER * _pose.flap, -_pose.fold, 0)
      ROC_GEM_MAT.emissiveIntensity = 1.4 + 0.6 * Math.sin(age * 8)
      root.updateMatrixWorld(true)
      if (fighting && age >= nextLaunch) {
        nextLaunch = age + ROC_LAUNCH.everyS
        launch(root, ROC_LAUNCH.event, ROC_LAUNCH.hangar)
        for (const w of STORM_ROC.weakPoints) if (weakPointHp(state, w.id) <= 0) launch(root, ROC_LAUNCH.crew + w.id, w.offset)
      }

      // It drags the harbour about (#2565): an island over the rails, then a pass of them, then the clouds.
      if (fighting && (!wings || flight.move === 'gust')) haul(0, _cam.x, gameTime())
      if (fighting && !wings) haul(flight.u < 3 ? 1 : 2, _cam.x, gameTime())

      const gusting = fighting && flight.move === 'gust'
      if (fighting && flight.move !== wasMove) {
        // Something to shoot while its weak points are shut.
        if (flight.move === 'swoop') flash(0, SWOOP_TRAUMA)
        else {
          if (gusting) flash(0, BOLT_TRAUMA)
          // A line, not a card: the card would hang over the rock.
          else if (night) eventBus.emit('wave:announce', ROC_NIGHT.label, 'line')
          for (let i = -1; i <= 1; i++) loose(root, 0.5 * i * ROC_LAYOUT.wingGem[0])
          nextThrow = age + ROC_THROW.every
        }
        wasMove = flight.move
      }
      if (!fighting && !thundered) {
        thundered = true
        flash(0, THUNDER_TRAUMA)
        burst(root.position, ROC_THUNDER_DEATH_STYLE)
      }

      if (fighting && (_carry.stage === 'grab' || (_carry.stage === 'hold' && _carry.n !== brokenCarry))) {
        if (!rockHeld) {
          // It tears the carry's island off the skyline (#1531), gone for the rest of the run.
          rockHeld = true
          grabbedAt = age
          isle = carriedIsland(_carry.n)
          takeIsland(_carry.n)
          if (isle) burst(_at.set(isle.x, isle.top, isle.z), GUARDIAN_DUST_CLOUD_DEATH_STYLE)
        }
        if (night) {
          root.localToWorld(rockPos.copy(CORE))
          nightHold(_hold, pressSeconds(flight, age), rockPos.distanceTo(_cam))
          rockRadius = _hold.radius
          rockPos.addScaledVector(_at.subVectors(_cam, rockPos).normalize(), _hold.front).y += ROCK_MID * rockRadius + _hold.over
        } else root.localToWorld(rockPos.copy(TALON))
        if (_carry.stage === 'grab') {
          // The island flies up into its claws; past the last island a rock comes up from below.
          if (isle) islandGrabAt(rockPos, isle, rockPos, _carry.k)
          else rockPos.y -= ROC_CARRY.rise * (1 - smooth(_carry.k))
        } else if (night) openRock(ROC_NIGHT.hits)
      } else if (rockHeld) {
        // Its carry's drop, or its defeat: it lets go.
        rockHeld = false
        dropRock()
      }
      if (rockFalling) {
        fallen = Math.min(1, fallen + dt / fallS)
        rockAt(rockPos, rockFrom, rockTo, fallen)
        if (fallen >= 1) endRock(true)
      }
      rockMid.copy(rockPos).y -= ROCK_MID * rockRadius
      const rm = rockMesh.current
      if (rm) {
        rm.visible = rockHeld || rockFalling
        rm.position.copy(rockPos)
        rm.rotation.set(0, (isle?.yaw ?? 0) + (age - grabbedAt) * 0.5, rockFalling ? fallen * 0.6 : 0)
        // An island shrinks to the rock its claws hold as it comes up.
        const grown = rockHeld && _carry.stage === 'grab' ? isle : undefined
        rm.scale.setScalar(grown ? grown.radius + (rockRadius - grown.radius) * smooth(_carry.k) : rockRadius)
      }

      const arcMesh = arcs.current
      if (arcMesh) {
        const hoisting = night && rockHeld
        const glow = rockGlow(rockMid.distanceTo(_cam))
        ROC_ROCK_MAT.emissiveIntensity = hoisting ? (0.55 + 0.25 * Math.sin(age * 12)) * glow : 0
        arcMesh.visible = gusting || hoisting
        if (arcMesh.visible && wingR.current && wingL.current) {
          _tipR.copy(TIP).applyMatrix4(wingR.current.matrix)
          _tipL.copy(TIP).applyMatrix4(wingL.current.matrix)
          if (hoisting) {
            root.worldToLocal(_a.copy(rockMid))
            const width = 1.5 + 3.5 * glow
            layArc(arcMesh, 0, _tipL, _a, width)
            layArc(arcMesh, 1, _tipR, _a, width)
          } else for (let i = 0; i < ROC_ARCS; i++) layArc(arcMesh, i, _tipL, _tipR)
          arcMesh.instanceMatrix.needsUpdate = true
        }
      }

      // Ball lightning while its sails hold steady, aimed beside where the camera is now so each one passes the rider.
      if (fighting && wings && !shut && age >= nextThrow) {
        nextThrow = age + ROC_THROW.every
        loose(root)
      }
      _right.setFromMatrixColumn(camera.matrixWorld, 0)
      _up.setFromMatrixColumn(camera.matrixWorld, 1)
      for (const b of pool) {
        if (!b.live) continue
        b.age += dt
        const s = b.age / ROC_THROW.flightS
        boltAt(b.pos, b.from, aimPoint(_a, _cam, _right, _up, b.side, THROW_AIM), s, b.seed)
        if (passedCamera(b.prevS, s)) flash(b.side, BOLT_TRAUMA)
        b.prevS = s
        if (s >= 1 + ROC_THROW.overshoot || !fighting) dropBolt(b)
      }
      layBolts()
    }

    return { move, pool, rockId, rock: () => (rockShootable ? rockMid : null) }
  }, [groundFn, id, track])

  useEffect(() => {
    const { pool, rock, rockId } = fight
    if (isE2E) e2eWriters.rocShots(pool, rock)
    return () => {
      for (const b of pool) if (b.live) dropBolt(b)
      if (rock()) unregisterCollisionTarget(rockId)
      if (isE2E) e2eBoss.projectiles = null
    }
  }, [fight])

  const wing = <mesh geometry={ROC_WING_GEO} material={ROC_MAT} />
  const body = (
    <>
      <mesh geometry={ROC_BODY_GEO} material={ROC_MAT} />
      <mesh geometry={ROC_TAIL_GLOW_GEO} material={ROC_GLOW_MAT} />
      <group ref={wingR} position={[...ROC_LAYOUT.shoulder]}>
        {wing}
      </group>
      <group ref={wingL} position={[-ROC_LAYOUT.shoulder[0], ROC_LAYOUT.shoulder[1], ROC_LAYOUT.shoulder[2]]} scale={[-1, 1, 1]}>
        {wing}
      </group>
      <instancedMesh
        ref={arcs}
        args={[ROC_ARC_GEO, ROC_GLOW_MAT, ROC_ARCS * ROC_ARC_SEGMENTS]}
        visible={false}
        frustumCulled={false}
      />
    </>
  )

  return (
    <BossBase
      {...props}
      spec={STORM_ROC}
      move={fight.move}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={ROC_FALL.exitSeconds}
      deathStyle={ROC_PART_DEATH_STYLE}
      defeatBurst={encore.burst}
    >
      <instancedMesh ref={bolts} args={[ROC_BOLT_GEO, ROC_GEM_MAT, ROC_THROW.pool]} visible={active} frustumCulled={false} count={0} />
      <mesh ref={rockMesh} geometry={ROC_ROCK_GEO} material={ROC_ROCK_MAT} scale={ROC_CARRY.rockRadius} visible={false} />
    </BossBase>
  )
}
