import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_DEFEAT_DEATH_STYLE, GUARDIAN_BREAK_DEATH_STYLE, GUARDIAN_DUST_CLOUD_DEATH_STYLE } from '@/effects/deathStyles'
import {
  ROC_BOLT_DEATH_STYLE,
  ROC_CLOUD_DEATH_STYLE,
  ROC_PART_DEATH_STYLE,
  ROC_THUNDER_DEATH_STYLE,
} from '@/effects/worldDeathStyles/sky'
import { BOSS_PROJECTILE_PREFIX, e2eBoss, isE2E } from '@/testing/e2eState'
import { indexAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { breakSpanAt, breakableSpansOnShow } from '@/track/trackBreaks.hot'
import { STORM_FLASH_EVENT } from '@/ui/hud/SnowSplat'
import { carriedIsland, putIslandsBack, takeIsland } from '@/levels/environments/biomes/sky/islandCarries'
import type { Island } from '@/levels/environments/biomes/sky/skyLayout'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { currentPhase, type WeakPointSpec } from './bossModel'
import type { WaveRelease } from '@/entities/spawning/waveRelease'
import { ROC_BOLT, ROC_LAYOUT, STORM_ROC } from './bossSpecs'
import { ROC_LAUNCH } from './rocLaunch'
import {
  ROC_ARCS, ROC_ARC_GEO, ROC_ARC_SEGMENTS, ROC_BODY_GEO, ROC_BOLT_GEO, ROC_CHEST_GEM_GEO, ROC_TAIL_GLOW_GEO, ROC_GEM_MAT,
  ROC_GEM_SHUT_MAT, ROC_GLOW_MAT, ROC_MAT, ROC_ROCK_GEO, ROC_ROCK_MAT, ROC_WING_GEM_GEO, ROC_WING_GEO,
} from './stormRocAssets'
import { flatForward, lookSlope } from './bossAim.hot'
import { aimPoint } from './bossProjectile.hot'
import { followHeading, smooth } from './bossCycle.hot'
import {
  ROC, ROC_CARRY, ROC_FALL, ROC_THROW, boltAt, carryAt, carryHover, chestOpen, carryLift, diveAt, gemsShut, landingIndex, passedCamera, spanLandingIndex,
  islandGrabAt, rockAt, rockFallSeconds, rocAnchor, rocPose, type CarryState, type DiveState, type RocPose,
  ROCK_KEEL,
} from './stormRocMotion.hot'

/** Its sails' shudder: each wing's pitch per unit of `RocPose.flap`. */
const SAIL_SHUDDER = 0.14
/** Ball lightning leaves its core this far in front of it. */
const BOLT_FROM = new THREE.Vector3(0, ROC_LAYOUT.chestGem[1], ROC_LAYOUT.chestGem[2] + 110)

/** Camera trauma as a ball lightning goes past or its dive's lightning strikes, at the bottom of a dive and at its thunderclap: [amount, seconds]. */
const BOLT_TRAUMA = [0.25, 0.3] as const
const DIVE_TRAUMA = [0.35, 0.5] as const
const THUNDER_TRAUMA = [0.6, 0.7] as const
const SMASH_TRAUMA = [0.55, 0.6] as const
/** A rock's middle under its turf, and its turf over its keel's tip (`islandGeometry`'s keel is ~0.93 radii deep). */
const ROCK_MID = 0.4 * ROC_CARRY.rockRadius

const _fwd = new THREE.Vector3()
const _cam = new THREE.Vector3()
const _anchor = new THREE.Vector3()
const _right = new THREE.Vector3()
const _up = new THREE.Vector3()
const _to = new THREE.Vector3()
const _at = new THREE.Vector3()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _tipR = new THREE.Vector3()
const _tipL = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _s = new THREE.Vector3()
const _yAxis = new THREE.Vector3(0, 1, 0)
const _one = new THREE.Vector3(1, 1, 1)
const _pose: RocPose = { dy: 0, pitch: 0, roll: 0, yaw: 0, flap: 0, fold: 0, drop: 0 }
const _dive: DiveState = { k: 0, tell: false, diving: false }
const _carry: CarryState = { stage: 'none', k: 0, n: 0 }
const TIP = new THREE.Vector3(...ROC_LAYOUT.wingTip)
const TALON = new THREE.Vector3(...ROC_CARRY.talon)
const _hangar = new THREE.Vector3()
const LAUNCH: WaveRelease = { at: _hangar, extra: ROC_LAUNCH.extra }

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
  eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
}

/** Lays `ROC_ARC_SEGMENTS` jittered segments of arc `k` from `a` to `b` (root frame), arched up over its head, into `mesh` from instance `k × segments`. */
function layArc(mesh: THREE.InstancedMesh, k: number, a: THREE.Vector3, b: THREE.Vector3) {
  const n = ROC_ARC_SEGMENTS
  _at.copy(a)
  for (let i = 1; i <= n; i++) {
    const s = i / n
    _to.lerpVectors(a, b, s)
    _to.y += 150 * Math.sin(Math.PI * s)
    // eslint-disable-next-line sc/no-math-random -- cosmetic: the arcs crackle afresh every frame
    if (i < n) _to.set(_to.x + (Math.random() - 0.5) * 50, _to.y + (Math.random() - 0.5) * 50, _to.z + (Math.random() - 0.5) * 40)
    _s.subVectors(_to, _at)
    const len = _s.length()
    _q.setFromUnitVectors(_yAxis, _s.divideScalar(Math.max(len, 1e-3)))
    _fwd.addVectors(_at, _to).multiplyScalar(0.5)
    mesh.setMatrixAt(k * n + i - 1, _m.compose(_fwd, _q, _s.set(5, len, 5)))
    _at.copy(_to)
  }
}

const wingGem = <mesh geometry={ROC_WING_GEM_GEO} material={ROC_GEM_MAT} />
const wingGemShut = <mesh geometry={ROC_WING_GEM_GEO} material={ROC_GEM_SHUT_MAT} />
const chestGem = <mesh geometry={ROC_CHEST_GEM_GEO} material={ROC_GEM_MAT} />
const chestGemShut = <mesh geometry={ROC_CHEST_GEM_GEO} material={ROC_GEM_SHUT_MAT} />

function renderWeakPoint(w: WeakPointSpec, exposed: boolean) {
  if (w.id === 'chest-gem') return exposed ? chestGem : chestGemShut
  return exposed ? wingGem : wingGemShut
}

/**
 * Sky Harbour's finale, the Kite Fortress (#1755, in the Storm Roc's place, #1174): the kite raiders' mothership rises out
 * of the cloud sea ahead on its anchor chains and rides the storm in the rider's frame, its sails shuddering in the gusts,
 * diving at the car after a lightning flash, throwing ball lightning from its storm core. Shoot the storm lanterns on its
 * wing sails, lit only while its sails hold steady. Then its crane claws carry rocks (#1402): it tears one off the islands
 * below, hangs over the track ahead with it and drops it on the rails: shoot it apart as it falls or it smashes onto the
 * track ahead. Its core is open all through, but while the rock falls. Struck down, it lets go, its wing sails fold and it
 * falls into the clouds.
 */
export default function StormRoc(props: BossProps) {
  const { id, active, groundFn, track } = props
  const wingR = useRef<THREE.Group>(null)
  const wingL = useRef<THREE.Group>(null)
  const arcs = useRef<THREE.InstancedMesh>(null)
  const bolts = useRef<THREE.InstancedMesh>(null)
  const rockMesh = useRef<THREE.Mesh>(null)
  const sim = useMemo(
    () => ({
      placed: false,
      heading: { x: 0, z: -1 },
      wasTell: false,
      wasDiving: false,
      nextThrow: 2,
      throws: 0,
      nextSide: 1 as 1 | -1,
      fallFrom: 0,
      under: false,
      thundered: false,
      /** Its age when it next sends where its hangar is, for the fight's kite raiders to launch from (#1796). */
      nextLaunch: 0,
      /** Its age when both storm lanterns were broken, -1 before. */
      wingsAt: -1,
      rock: {
        id: `${BOSS_PROJECTILE_PREFIX}${id}:rock`,
        /** In its claws (grabbed or held). */
        held: false,
        /** The island this carry tore off the skyline (#1531), none past the last. */
        isle: undefined as Island | undefined,
        /** Its age when this carry's grab started: the rock turns from its island's yaw from then. */
        grabbedAt: 0,
        falling: false,
        /** Its fall so far, 0 → 1, over `fallS` s. */
        s: 0,
        fallS: 1,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        /** The track sample it falls onto. */
        toIndex: 0,
        /** Its turf's middle (the mesh's origin), and the middle of the whole rock (its target). */
        pos: new THREE.Vector3(),
        mid: new THREE.Vector3(),
      },
      bolts: Array.from({ length: ROC_THROW.pool }, (_, i): Bolt => ({
        id: `${BOSS_PROJECTILE_PREFIX}${id}:${i}`,
        live: false,
        age: 0,
        prevS: 0,
        seed: i * 1.7,
        side: 1,
        from: new THREE.Vector3(),
        pos: new THREE.Vector3(),
      })),
    }),
    [id],
  )

  const layBolts = useCallback(() => {
    const mesh = bolts.current
    if (!mesh) return
    let n = 0
    for (let i = 0; i < sim.bolts.length; i++) {
      const b = sim.bolts[i]
      if (!b.live) continue
      _q.setFromEuler(_e.set(b.age * 7, b.age * 5 + i, 0))
      // eslint-disable-next-line sc/no-math-random -- cosmetic: ball lightning flickers in size
      mesh.setMatrixAt(n++, _m.compose(b.pos, _q, _s.copy(_one).multiplyScalar(0.85 + 0.3 * Math.random())))
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  }, [sim])

  const dropBolt = useCallback((b: Bolt) => {
    b.live = false
    unregisterCollisionTarget(b.id)
  }, [])

  const shootBolt = useCallback(
    (b: Bolt) => {
      if (!b.live) return
      dropBolt(b)
      // A normal kill with no pop: it bursts on the hit.
      scoreKill(ROC_BOLT.score)
      emitKill(b.pos.clone(), ROC_BOLT.score, ROC_BOLT_DEATH_STYLE)
      layBolts()
    },
    [dropBolt, layBolts],
  )

  const throwBolt = useCallback(
    (from: THREE.Vector3) => {
      const b = sim.bolts.find((s) => !s.live)
      if (!b) return
      b.from.copy(from)
      b.pos.copy(from)
      b.live = true
      b.age = 0
      b.prevS = 0
      b.side = sim.nextSide
      sim.nextSide = -sim.nextSide as 1 | -1
      registerCollisionTarget({
        id: b.id,
        getPosition: () => b.pos,
        radiusSq: ROC_BOLT.radius * ROC_BOLT.radius,
        onHit: () => shootBolt(b),
      })
    },
    [sim, shootBolt],
  )

  /** The rock stops falling: shot apart in the air, or smashed onto the rails (`landed`). */
  const endRock = useCallback(
    (landed: boolean) => {
      const r = sim.rock
      if (!r.falling) return
      r.falling = false
      unregisterCollisionTarget(r.id)
      const pool = getExplosionPool()
      if (landed) {
        pool?.explode(r.to, GUARDIAN_BREAK_DEATH_STYLE)
        pool?.explode(r.to, GUARDIAN_DUST_CLOUD_DEATH_STYLE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, SMASH_TRAUMA[0], SMASH_TRAUMA[1])
        // On a breakable span the rails there are gone: the car jumps the break (#1498).
        breakSpanAt(track.t[r.toIndex])
      } else {
        // It pays nothing: its points are its lanterns and core, and shooting the rock saves the rails.
        pool?.explode(r.mid, GUARDIAN_BREAK_DEATH_STYLE)
      }
    },
    [sim, track],
  )

  /** Lets the rock go where it is now, to fall onto the rails ahead of the car. */
  const dropRock = useCallback(() => {
    const r = sim.rock
    const car = indexAtT(track, rideProgress())
    const aimed = spanLandingIndex(track, car, breakableSpansOnShow())
    const i = aimed >= 0 ? aimed : landingIndex(track, car, r.pos.x, r.pos.z)
    r.to.set(track.x[i], track.y[i] + ROCK_KEEL, track.z[i])
    r.toIndex = i
    r.from.copy(r.pos)
    r.s = 0
    r.fallS = rockFallSeconds(r.from.y - r.to.y)
    r.falling = true
    registerCollisionTarget({
      id: r.id,
      getPosition: () => r.mid,
      radiusSq: ROC_CARRY.rockRadius * ROC_CARRY.rockRadius,
      onHit: () => endRock(false),
    })
  }, [sim, track, endRock])

  // Mounted once a run: the islands its last run carried off are back.
  useEffect(putIslandsBack, [])

  useEffect(() => {
    if (isE2E) {
      e2eBoss.projectiles = () => {
        const live = sim.bolts.filter((b) => b.live).map((b) => b.pos)
        return sim.rock.falling ? [...live, sim.rock.mid] : live
      }
    }
    return () => {
      for (const b of sim.bolts) if (b.live) dropBolt(b)
      if (sim.rock.falling) unregisterCollisionTarget(sim.rock.id)
      if (isE2E) e2eBoss.projectiles = null
    }
  }, [sim, dropBolt])

  const move = useCallback(
    ({ root, camera, retract, state, dt, age, sinceDefeat }: BossFrame) => {
      const fighting = sinceDefeat < 0
      if (fighting && sim.wingsAt < 0 && currentPhase(state) > 0) sim.wingsAt = age
      const wings = sim.wingsAt < 0
      // Its dives and ball lightning are its lanterns' phase; then it carries rocks.
      diveAt(_dive, fighting && wings ? age : -1)
      carryAt(_carry, fighting && !wings ? age - sim.wingsAt : -1)
      rocPose(_pose, age, _dive, sinceDefeat)
      // It fights back (#1059): its lanterns shut while its sails shudder, then its core while the rock it let go falls.
      const shut = fighting && (wings ? gemsShut(age) : !chestOpen(_carry, sim.rock.held || sim.rock.falling))
      for (const w of STORM_ROC.weakPoints) retract(w.id, shut)

      const slope = lookSlope(camera.getWorldDirection(_fwd))
      flatForward(camera, _fwd)
      followHeading(sim.heading, _fwd.x, _fwd.z, dt, !sim.placed, ROC.headingTau)
      const h = sim.heading
      camera.getWorldPosition(_cam)
      rocAnchor(_anchor, _cam, h, age, _dive.k, groundFn, slope, carryHover(_carry))
      _anchor.y += _pose.dy + carryLift(_carry)

      const k = 1 - Math.exp(-dt / ROC.followTau)
      if (!sim.placed) {
        root.rotation.order = 'YXZ'
        root.position.copy(_anchor)
        sim.placed = true
      } else if (fighting) {
        // Its rise and its dive are its own: only the circle is eased.
        root.position.x += (_anchor.x - root.position.x) * k
        root.position.z += (_anchor.z - root.position.z) * k
        root.position.y = age < ROC.riseSeconds || _dive.k > 0 ? _anchor.y : root.position.y + (_anchor.y - root.position.y) * k
        sim.fallFrom = root.position.y
      } else {
        root.position.x += (_anchor.x - root.position.x) * k
        root.position.z += (_anchor.z - root.position.z) * k
        root.position.y = sim.fallFrom - _pose.drop
        if (!sim.under && root.position.y < groundFn(root.position.x, root.position.z) - ROC_FALL.under) {
          sim.under = true
          root.visible = false
          getExplosionPool()?.explode(_at.set(root.position.x, groundFn(root.position.x, root.position.z), root.position.z), ROC_CLOUD_DEATH_STYLE)
        }
      }
      // Its face (+z) at the rider. Its sails shudder about their middle spar, where the lanterns hang, so a lantern stays
      // on its sail; they fold back only once it is struck down.
      root.rotation.set(_pose.pitch, Math.atan2(-h.x, -h.z) + _pose.yaw, _pose.roll)
      wingR.current?.rotation.set(SAIL_SHUDDER * _pose.flap, _pose.fold, 0)
      wingL.current?.rotation.set(SAIL_SHUDDER * _pose.flap, -_pose.fold, 0)
      ROC_GEM_MAT.emissiveIntensity = 1.4 + 0.6 * Math.sin(age * 8)
      root.updateMatrixWorld(true)
      if (fighting && age >= sim.nextLaunch) {
        sim.nextLaunch = age + ROC_LAUNCH.everyS
        root.localToWorld(_hangar.fromArray(ROC_LAUNCH.hangar))
        eventBus.emit(ROC_LAUNCH.event, LAUNCH)
      }

      if (fighting && _dive.tell && !sim.wasTell) flash(0, BOLT_TRAUMA)
      sim.wasTell = fighting && _dive.tell
      if (fighting && wings && sim.wasDiving && !_dive.diving) flash(0, DIVE_TRAUMA)
      sim.wasDiving = _dive.diving
      if (!fighting && !sim.thundered) {
        sim.thundered = true
        flash(0, THUNDER_TRAUMA)
        getExplosionPool()?.explode(root.getWorldPosition(_at), ROC_THUNDER_DEATH_STYLE)
      }

      const r = sim.rock
      if (fighting && (_carry.stage === 'grab' || _carry.stage === 'hold')) {
        if (!r.held) {
          // It tears the carry's island off the skyline (#1531), gone for the rest of the run.
          r.held = true
          r.grabbedAt = age
          r.isle = carriedIsland(_carry.n)
          takeIsland(_carry.n)
          if (r.isle) getExplosionPool()?.explode(_at.set(r.isle.x, r.isle.top, r.isle.z), GUARDIAN_DUST_CLOUD_DEATH_STYLE)
        }
        root.localToWorld(r.pos.copy(TALON))
        if (_carry.stage === 'grab') {
          // The island flies up into its claws; past the last island a rock comes up from below.
          if (r.isle) islandGrabAt(r.pos, r.isle, r.pos, _carry.k)
          else r.pos.y -= ROC_CARRY.rise * (1 - smooth(_carry.k))
        }
      } else if (r.held) {
        // Its carry's drop, or its defeat: it lets go.
        r.held = false
        dropRock()
      }
      if (r.falling) {
        r.s = Math.min(1, r.s + dt / r.fallS)
        rockAt(r.pos, r.from, r.to, r.s)
        if (r.s >= 1) endRock(true)
      }
      r.mid.copy(r.pos).y -= ROCK_MID
      const rm = rockMesh.current
      if (rm) {
        rm.visible = r.held || r.falling
        rm.position.copy(r.pos)
        rm.rotation.set(0, (r.isle?.yaw ?? 0) + (age - r.grabbedAt) * 0.5, r.falling ? r.s * 0.6 : 0)
        // An island shrinks to the rock its claws hold as it comes up.
        const isle = r.held && _carry.stage === 'grab' ? r.isle : undefined
        rm.scale.setScalar(isle ? isle.radius + (ROC_CARRY.rockRadius - isle.radius) * smooth(_carry.k) : ROC_CARRY.rockRadius)
      }

      const arcMesh = arcs.current
      if (arcMesh) {
        arcMesh.visible = fighting && _dive.tell
        if (arcMesh.visible && wingR.current && wingL.current) {
          wingR.current.localToWorld(_tipR.copy(TIP))
          wingL.current.localToWorld(_tipL.copy(TIP))
          root.worldToLocal(_tipR)
          root.worldToLocal(_tipL)
          for (let i = 0; i < ROC_ARCS; i++) layArc(arcMesh, i, _tipL, _tipR)
          arcMesh.instanceMatrix.needsUpdate = true
        }
      }

      // Ball lightning from its core while its sails hold steady, aimed beside where the camera is now so each one passes the rider.
      // Capped at `ROC_BOLT.max`, the bolt kills the server's score limits allow (`api/_lib/levelLimits.ts`), as the Yeti caps its snowballs.
      if (fighting && wings && !shut && _dive.k === 0 && !_dive.tell && age >= sim.nextThrow && sim.throws < ROC_BOLT.max) {
        sim.nextThrow = age + ROC_THROW.every
        sim.throws += 1
        throwBolt(root.localToWorld(_a.copy(BOLT_FROM)))
      }
      _right.setFromMatrixColumn(camera.matrixWorld, 0)
      _up.setFromMatrixColumn(camera.matrixWorld, 1)
      for (const b of sim.bolts) {
        if (!b.live) continue
        b.age += dt
        const s = b.age / ROC_THROW.flightS
        boltAt(b.pos, b.from, aimPoint(_b, _cam, _right, _up, b.side, ROC_THROW), s, b.seed)
        if (passedCamera(b.prevS, s)) flash(b.side, BOLT_TRAUMA)
        b.prevS = s
        if (s >= 1 + ROC_THROW.overshoot || !fighting) dropBolt(b)
      }
      layBolts()
    },
    [groundFn, sim, throwBolt, dropBolt, layBolts, dropRock, endRock],
  )

  const body = (
    <>
      <mesh geometry={ROC_BODY_GEO} material={ROC_MAT} />
      <mesh geometry={ROC_TAIL_GLOW_GEO} material={ROC_GLOW_MAT} />
      <group ref={wingR} position={[...ROC_LAYOUT.shoulder]}>
        <mesh geometry={ROC_WING_GEO} material={ROC_MAT} />
      </group>
      <group ref={wingL} position={[-ROC_LAYOUT.shoulder[0], ROC_LAYOUT.shoulder[1], ROC_LAYOUT.shoulder[2]]} scale={[-1, 1, 1]}>
        <mesh geometry={ROC_WING_GEO} material={ROC_MAT} />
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
      move={move}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={ROC_FALL.exitSeconds}
      deathStyle={ROC_PART_DEATH_STYLE}
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
    >
      <instancedMesh ref={bolts} args={[ROC_BOLT_GEO, ROC_GLOW_MAT, ROC_THROW.pool]} visible={active} frustumCulled={false} count={0} />
      <mesh ref={rockMesh} geometry={ROC_ROCK_GEO} material={ROC_ROCK_MAT} scale={ROC_CARRY.rockRadius} visible={false} />
    </BossBase>
  )
}
