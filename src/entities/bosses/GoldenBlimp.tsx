import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { BALLOON_GEO } from '@/entities/enemies/SharedEnemyAssets'
import { BOSS_DEFEAT_DEATH_STYLE, GOLDEN_TARGET_DEATH_STYLE, PARK_DUST_DEATH_STYLE, scaleDeathStyle } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { eventBus } from '@/core/EventBus'
import { rideProgress } from '@/track/rideProgress.hot'
import BossBase, { type BossFrame, type BossHitEvent, type BossProps } from './BossBase'
import { currentPhase, isExposed, type WeakPointSpec } from './bossModel'
import { BLIMP_LAYOUT, GOLDEN_BLIMP, blimpHullRadius } from './bossSpecs'
import {
  BLIMP_BALLOON_MAT, BLIMP_BULB_DARK_MAT, BLIMP_BULB_GEOS, BLIMP_BULB_LIT_MAT, BLIMP_BULLSEYE_GEO, BLIMP_BULLSEYE_MAT, BLIMP_HATCH_DOOR_GEO, BLIMP_HATCH_HINGE_Z, BLIMP_TARGET, BLIMP_CABLE_GEO, BLIMP_CABLE_MAT, BLIMP_CELL_GEO, BLIMP_GONDOLA_EXPOSED_MAT, BLIMP_GONDOLA_GEO,
  BLIMP_GONDOLA_MAT, BLIMP_GLINT_GEO, BLIMP_GRAPPLE_GEO, BLIMP_GLINT_MAT, BLIMP_HOOK_GEO, BLIMP_HULL_GEO, BLIMP_HULL_MAT, BLIMP_PROP_AT, BLIMP_PROP_GEO,
} from './blimpAssets'
import { flatForward } from './bossAim.hot'
import { leadHeading, type LeadTiming } from './bossCycle.hot'
import { hatchShut, hatchSwing, hatchTell, towStage, waitsForTow } from './blimpMotion.hot'
import { BLIMP_HOVER, balloonsLeftX, flyHeight, hoverAnchor, hullFloor, type BlimpPose } from './blimpFlight.hot'
import { BLIMP_TOW as TOW, BLIMP_HANDOFF, crashDrift, crippledDrop, crippledPitch, escapeClimb, grappleReach, hangGrapple, towAnchor, whipProgress } from './blimpTow.hot'
import { BLIMP_CRASH_EVENT, BLIMP_GRAPPLE_EVENT, BLIMP_HATCH_EVENT, BLIMP_RELEASE_EVENT, BLIMP_SET_DOWN_EVENT } from '@/track/towCatch.hot'

/**
 * Its heading leads the rider's turn by the heading's own lag, so through the finale's helix (a turn every six seconds,
 * #937) it stays in front instead of trailing round behind the rider.
 */
const HEADING: LeadTiming = { rateTau: 0.6, headingTau: 0.4, lead: 0.4 }
const FALL_ACCEL = 90
const FALL_PITCH = 0.5
const EXIT_SECONDS = 3.5
/** Down on the ground it deflates to `FLAT` of its height over this, behind a burst of dust, and is gone. */
const DEFLATE_SECONDS = 0.8
/** A blimp that crashed off the tow lies deflated beside the track this much longer, in the rider's view (#1890). */
const WRECK_SECONDS = 2
const FLAT = 0.3
const LANDING_DUST = scaleDeathStyle(PARK_DUST_DEATH_STYLE, 4)
/** The crash's burst at the hull's middle, on top of its dust (#1890). */
const CRASH_BURST = scaleDeathStyle(BOSS_DEFEAT_DEATH_STYLE, 0.6)
/** Propeller, radians a second; it winds down as the blimp falls. */
const PROP_SPIN = 14
/** A glint runs nose to tail over the envelope every GLINT_EVERY seconds, taking GLINT_SECONDS. */
const GLINT_EVERY = 4.5
const GLINT_SECONDS = 1.4
const GLINT_WIDTH = 20
const GLINT_OPACITY = 0.7
const { hullX, hullRx, hullR } = BLIMP_LAYOUT
const DUST_AT = [hullX - hullRx * 0.6, hullX, hullX + hullRx * 0.6] as const
/**
 * Shown only once it has the car (`waitsForTow`): phase 1 can't be beaten before the tow. The gondola is not in it: its
 * hatch decides its retraction, and two calls a frame disagreeing would commit a React render on every frame.
 */
const TOW_POINTS = GOLDEN_BLIMP.weakPoints.filter((w) => w.phase === 1 && w.id !== 'gondola').map((w) => w.id)

const _fwd = new THREE.Vector3()
const _anchor = new THREE.Vector3()
const _towAnchor = new THREE.Vector3()
const _camPos = new THREE.Vector3()
const _look = new THREE.Vector3()
/**
 * Local x the tow centres in the view while balloons are left: halfway from here, between them and the hull, to the middle
 * of those still up (`balloonsLeftX`), so the last ones aren't at the frame's edge as "Hold on!" begins (#2175).
 */
const BALLOONS_X = -150
/** Then the gondola sits this far beside the rider's line of sight, so the grapple's hook near the car doesn't cover its target (#1889). */
const GONDOLA_ASIDE = 80
const _dust = new THREE.Vector3()

/** Radians the hatch's doors swing out to. */
const DOOR_OPEN = 1.9
/** The marquee bulbs' chase in the tell, steps a second. */
const CHASE_RATE = 10
/** A hit on the open gondola jolts it this much bigger, easing back at this rate a second. */
const JOLT = 0.18
const JOLT_RATE = 14
const GONDOLA_HIT_BURST = scaleDeathStyle(GOLDEN_TARGET_DEATH_STYLE, 1.6)

/** Cables are thin: a shot past one still reaches what is behind it (`lineOfSight.ts`). */
const SEE_THROUGH = { seeThrough: true }
const towLine = <mesh geometry={BLIMP_CABLE_GEO} material={BLIMP_CABLE_MAT} userData={SEE_THROUGH} />

/**
 * Theme Park finale: pop its five towed balloons as it weaves; then, on a track with a tow, it grapples the car and carries
 * it, its two gas cells and the gondola (through its hatch's windows) shown from below until it sags on the cable.
 */
export default function GoldenBlimp(props: BossProps) {
  const { tow, track } = props
  const { groundFn } = props
  const motion = useRef({
    placed: false,
    heading: { x: 0, z: 0, rate: 0, lastX: 0, lastZ: 0 },
    fallSpeed: 0,
    exposedAt: -1,
    /** Whether it waits for the tow (`waitsForTow`), and whether the car has reached it. */
    waits: false,
    towed: false,
    heldOn: false,
    /** Its age as it set the car down on the rails at the tow's end and as it let go (#1890); -1 until then. */
    setDownAt: -1,
    releasedAt: -1,
    /** Where it began to fall and the rider's heading then (x, z), for a towed blimp's crash beside the track. */
    fallX: 0,
    fallZ: 0,
    headX: 0,
    headZ: 0,
    /** 0 hovering as before the tow, 1 on its anchor. */
    blend: 0,
    /** Local x it centres in the rider's view on the tow, and on its crossing before it (`balloonsLeftX`). */
    centre: BALLOONS_X,
    hoverCentre: 0,
    /** Seconds after its defeat it started to fall, and it touched the ground; -1 until then. */
    fallFrom: -1,
    landedAt: -1,
    pose: { x: 0, z: 0, rx: 1, rz: 0, pitch: 0, roll: 0, squash: 1, balloons: true } as BlimpPose,
    /** Last frame's x, z give its velocity for the floor's lead. */
    lastX: 0,
    lastZ: 0,
    /** The hatch as last told (`BLIMP_HATCH_EVENT`), and the gondola's last hit. */
    hatchShut: true,
    hitPending: false,
    hitAt: -Infinity,
  }).current
  const prop = useRef<THREE.Mesh>(null)
  const glint = useRef<THREE.Mesh>(null)
  const grapple = useRef<THREE.Mesh>(null)
  const hook = useRef<THREE.Mesh>(null)
  const gondola = useRef<THREE.Group>(null)
  const doorL = useRef<THREE.Mesh>(null)
  const doorR = useRef<THREE.Mesh>(null)
  const bulbsA = useRef<THREE.Mesh>(null)
  const bulbsB = useRef<THREE.Mesh>(null)

  // A hit on the open target: the hidden golden target's gold sparks, and the gondola jolts (#1889).
  useEffect(() => {
    const onHit = (e: unknown) => {
      const hit = e as BossHitEvent
      if (hit.id !== props.id || hit.weakPoint !== 'gondola' || hit.destroyed) return
      motion.hitPending = true
      getExplosionPool()?.explode(hit.position, GONDOLA_HIT_BURST)
    }
    eventBus.on('boss:hit', onHit)
    return () => eventBus.off('boss:hit', onHit)
  }, [motion, props.id])

  const land = useCallback(
    (root: THREE.Object3D, sinceDefeat: number) => {
      motion.landedAt = sinceDefeat
      motion.fallSpeed = 0
      root.updateMatrixWorld()
      for (const x of DUST_AT) getExplosionPool()?.explode(root.localToWorld(_dust.set(x, -hullR, 0)), LANDING_DUST)
      getExplosionPool()?.explode(root.localToWorld(_dust.set(hullX, 0, 0)), CRASH_BURST)
      eventBus.emit(BLIMP_CRASH_EVENT, _dust)
    },
    [motion],
  )

  const move = useCallback(
    ({ root, parts, camera, state, retract, dt, age, sinceDefeat }: BossFrame) => {
      const t = rideProgress()
      if (tow && !motion.placed) motion.waits = waitsForTow(t, tow.from, tow.to, TOW.reach / track.length)
      const stage = tow && motion.waits ? towStage(t, tow.from, tow.to, TOW.holdOn / track.length) : 'before'
      if (stage === 'carried' && !motion.towed) {
        motion.towed = true
        if (motion.placed) eventBus.emit(BLIMP_GRAPPLE_EVENT)
      }
      if (stage !== 'before' && !motion.heldOn && sinceDefeat < 0) {
        motion.heldOn = true
        eventBus.emit('wave:incoming', 'Hold on!')
      }
      // At the tow's end it sets the car down on the rails, holds it a moment and lets go, its line whipping away (#1890).
      if (stage === 'after' && motion.towed && motion.setDownAt < 0) {
        motion.setDownAt = age
        eventBus.emit(BLIMP_SET_DOWN_EVENT)
      }
      const whip = motion.setDownAt < 0 ? 0 : whipProgress(age - motion.setDownAt)
      if (whip > 0 && motion.releasedAt < 0) {
        motion.releasedAt = age
        eventBus.emit(BLIMP_RELEASE_EVENT)
      }
      const onCable = stage === 'carried' || (motion.setDownAt >= 0 && motion.releasedAt < 0)
      // Coming up to the set-down it swings right of the track and comes down low, in the view the drop pitches down.
      const settling = tow && motion.towed && (motion.setDownAt >= 0 || t > tow.to - BLIMP_HANDOFF.lowers / track.length)
      // Let go unbeaten, it stays on its tow place and climbs away.
      const escaping = motion.releasedAt >= 0 && sinceDefeat < 0
      const carrying = stage === 'holdOn' || onCable || escaping
      if (sinceDefeat >= 0 && motion.fallFrom < 0 && !onCable) motion.fallFrom = sinceDefeat
      const sinceFall = motion.fallFrom < 0 ? -1 : sinceDefeat - motion.fallFrom

      flatForward(camera, _fwd)
      leadHeading(motion.heading, _fwd.x, _fwd.z, dt, !motion.placed, HEADING)
      const h = motion.heading
      const pose = motion.pose
      pose.balloons = currentPhase(state) === 0
      camera.getWorldPosition(_camPos)
      const balloonsX = balloonsLeftX(state.hp)
      motion.hoverCentre = motion.placed ? motion.hoverCentre + (balloonsX - motion.hoverCentre) * (1 - Math.exp(-dt / BLIMP_HOVER.followTau)) : balloonsX
      _anchor.y = hoverAnchor(pose, _camPos.x, _camPos.y, _camPos.z, h.x, h.z, age, groundFn, motion.hoverCentre)
      _anchor.x = pose.x
      _anchor.z = pose.z
      // Summoned on the tow or its "Hold on!", it is already on its tow place.
      if (!motion.placed && carrying) motion.blend = 1
      motion.blend += ((carrying ? 1 : 0) - motion.blend) * (1 - Math.exp(-dt / TOW.blendTau))
      if (motion.blend > 0.001) {
        const centre = settling ? hullX - BLIMP_HANDOFF.side : currentPhase(state) === 0 ? (balloonsX + BALLOONS_X) / 2 : hullX + GONDOLA_ASIDE
        motion.centre += (centre - motion.centre) * (1 - Math.exp(-dt / TOW.blendTau))
        towAnchor(_towAnchor, _camPos, h.x, h.z, camera.getWorldDirection(_look), motion.centre)
        if (sinceDefeat >= 0) _towAnchor.y -= crippledDrop(sinceDefeat)
        if (escaping) _towAnchor.y += escapeClimb(age - motion.releasedAt)
        _anchor.lerp(_towAnchor, motion.blend)
      }

      root.rotation.y = Math.atan2(-h.x, -h.z)
      root.rotation.x = Math.sin(age * 0.5) * 0.03
      // Beaten, its nose goes over at once and it rocks on the cable (`crippledPitch`); it falls from that pitch at the rails.
      const sag = sinceDefeat < 0 ? 0 : crippledPitch(sinceDefeat) + (sinceFall < 0 ? Math.sin(age * 5) * 0.05 * Math.exp(-sinceDefeat) : 0)
      root.rotation.z = sinceDefeat < 0 ? Math.sin(age * 0.7) * 0.03 : -Math.min(FALL_PITCH, sag + Math.max(0, sinceFall) * 0.25)
      pose.pitch = root.rotation.x
      pose.roll = root.rotation.z
      pose.squash = motion.landedAt < 0 ? 1 : 1 - (1 - FLAT) * Math.min(1, (sinceDefeat - motion.landedAt) / DEFLATE_SECONDS)
      root.scale.y = pose.squash

      const k = 1 - Math.exp(-dt / (carrying ? TOW.blendTau : BLIMP_HOVER.followTau))
      if (!motion.placed) {
        root.position.copy(_anchor)
        motion.lastX = _anchor.x
        motion.lastZ = _anchor.z
        motion.placed = true
      }
      if (sinceFall < 0) {
        root.position.x = _anchor.x
        root.position.z = _anchor.z
        motion.fallX = _anchor.x
        motion.fallZ = _anchor.z
        motion.headX = h.x
        motion.headZ = h.z
      } else if (motion.towed) {
        // Let go of the car, it falls back towards the rider, right of the track (`BLIMP_HANDOFF`).
        const drift = crashDrift(sinceFall) * BLIMP_HANDOFF.back
        root.position.x = motion.fallX - motion.headX * drift
        root.position.z = motion.fallZ - motion.headZ * drift
      } else {
        root.position.x += (_anchor.x - root.position.x) * k
        root.position.z += (_anchor.z - root.position.z) * k
      }
      pose.x = root.position.x
      pose.z = root.position.z
      const vx = dt > 0 ? (pose.x - motion.lastX) / dt : 0
      const vz = dt > 0 ? (pose.z - motion.lastZ) / dt : 0
      motion.lastX = pose.x
      motion.lastZ = pose.z
      if (sinceFall < 0) {
        root.position.y = flyHeight(root.position.y, _anchor.y, k, groundFn, pose, vx, vz, settling ? BLIMP_HANDOFF.clearance : undefined)
      } else {
        motion.fallSpeed += FALL_ACCEL * dt
        const ground = hullFloor(groundFn, pose, 0)
        root.position.y = Math.max(ground, root.position.y - motion.fallSpeed * dt)
        if (motion.landedAt < 0 && root.position.y <= ground) land(root, sinceDefeat)
      }

      // Its line drops to the car through the "Hold on!" and takes it as the rails end (#1888).
      const reach = tow && (stage === 'holdOn' || stage === 'carried' || motion.setDownAt >= 0) ? grappleReach(t, tow.from, TOW.drop / track.length) : 0
      if (grapple.current && hook.current) hangGrapple(grapple.current, hook.current, root, _camPos, h.x, h.z, tow?.cable ?? 0, reach, whip)

      for (let i = 0; i < GOLDEN_BLIMP.weakPoints.length; i++) {
        const w = GOLDEN_BLIMP.weakPoints[i]
        const part = parts.get(w.id)
        if (part && w.phase === 0) part.position.y = w.offset[1] + Math.sin(age * 1.7 + i * 1.3) * 6
      }
      // Beaten, the propeller sputters (on and off at 2 Hz) until it falls, then winds down.
      const sputter = Math.sin(age * 4 * Math.PI) > 0 ? 0.6 : 0.1
      if (prop.current) prop.current.rotation.x += PROP_SPIN * dt * (sinceFall < 0 ? (sinceDefeat < 0 ? 1 : sputter) : Math.max(0, 1 - sinceFall / EXIT_SECONDS))
      if (glint.current) {
        const s = (age % GLINT_EVERY) / GLINT_SECONDS
        const x = hullX + hullRx * (1 - 2 * s)
        const r = blimpHullRadius(x)
        glint.current.visible = s < 1 && r > 0
        glint.current.position.x = x
        glint.current.scale.set(GLINT_WIDTH, r, r)
        BLIMP_GLINT_MAT.opacity = GLINT_OPACITY * Math.sin(Math.PI * Math.min(1, s))
      }
      // Its balloons gone and the car on its cable, the gondola's hatch opens and shuts on its beat until the blimp falls.
      const waiting = motion.waits && !motion.towed && sinceDefeat < 0
      for (let i = 0; i < TOW_POINTS.length; i++) retract(TOW_POINTS[i], waiting)
      if (sinceDefeat < 0 && !waiting && motion.exposedAt < 0 && currentPhase(state) === 1) motion.exposedAt = age
      const hatchLive = !waiting && sinceDefeat < 0 && motion.exposedAt >= 0
      const sinceExposed = age - motion.exposedAt
      const shut = waiting || (hatchLive && hatchShut(sinceExposed))
      retract('gondola', shut)
      if (isExposed(state, 'gondola')) BLIMP_GONDOLA_EXPOSED_MAT.emissiveIntensity = 1 + 0.6 * Math.sin(age * 7)
      if (hatchLive && shut !== motion.hatchShut) {
        motion.hatchShut = shut
        eventBus.emit(BLIMP_HATCH_EVENT, shut ? 'shut' : 'open')
      }
      // The gallery's target: its doors swing out and its bulbs chase in the tell, all lit while it is open, dark shut.
      const swing = hatchLive ? hatchSwing(sinceExposed) : 0
      const door = DOOR_OPEN * swing * swing * (3 - 2 * swing)
      if (doorL.current) doorL.current.rotation.y = -door
      if (doorR.current) doorR.current.rotation.y = Math.PI + door
      const chase = hatchLive && hatchTell(sinceExposed)
      const step = Math.floor(age * CHASE_RATE) % 2 === 0
      if (bulbsA.current) bulbsA.current.material = (hatchLive && !shut) || (chase && step) ? BLIMP_BULB_LIT_MAT : BLIMP_BULB_DARK_MAT
      if (bulbsB.current) bulbsB.current.material = (hatchLive && !shut) || (chase && !step) ? BLIMP_BULB_LIT_MAT : BLIMP_BULB_DARK_MAT
      if (motion.hitPending) {
        motion.hitPending = false
        motion.hitAt = age
      }
      if (gondola.current) gondola.current.scale.setScalar(1 + JOLT * Math.exp(-(age - motion.hitAt) * JOLT_RATE))
    },
    [groundFn, land, motion, tow, track],
  )
  const exitSeconds = useCallback(
    () => (motion.fallFrom < 0 ? Infinity : Math.min(motion.fallFrom + EXIT_SECONDS, motion.landedAt < 0 ? Infinity : motion.landedAt + DEFLATE_SECONDS) + (motion.towed ? WRECK_SECONDS : 0)),
    [motion],
  )

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    const material = exposed ? BLIMP_GONDOLA_EXPOSED_MAT : BLIMP_GONDOLA_MAT
    if (w.id === 'gondola') {
      const { radius, y } = BLIMP_TARGET
      return (
        <group ref={gondola}>
          <mesh geometry={BLIMP_GONDOLA_GEO} material={material} />
          <mesh geometry={BLIMP_BULLSEYE_GEO} material={BLIMP_BULLSEYE_MAT} />
          <mesh ref={doorL} geometry={BLIMP_HATCH_DOOR_GEO} material={BLIMP_GONDOLA_MAT} position={[-radius, y, BLIMP_HATCH_HINGE_Z]} />
          <mesh ref={doorR} geometry={BLIMP_HATCH_DOOR_GEO} material={BLIMP_GONDOLA_MAT} position={[radius, y, BLIMP_HATCH_HINGE_Z]} rotation-y={Math.PI} />
          <mesh ref={bulbsA} geometry={BLIMP_BULB_GEOS[0]} material={BLIMP_BULB_DARK_MAT} />
          <mesh ref={bulbsB} geometry={BLIMP_BULB_GEOS[1]} material={BLIMP_BULB_DARK_MAT} />
        </group>
      )
    }
    if (w.phase === 1) return <mesh geometry={BLIMP_CELL_GEO} material={material} />
    return <mesh geometry={BALLOON_GEO} material={BLIMP_BALLOON_MAT} scale={BLIMP_LAYOUT.balloonScale} />
  }, [])

  const body = (
    <>
      <mesh geometry={BLIMP_HULL_GEO} material={BLIMP_HULL_MAT} />
      <mesh ref={prop} geometry={BLIMP_PROP_GEO} material={BLIMP_HULL_MAT} position={BLIMP_PROP_AT} />
      <mesh ref={glint} geometry={BLIMP_GLINT_GEO} material={BLIMP_GLINT_MAT} visible={false} />
    </>
  )

  return (
    <BossBase
      {...props}
      spec={GOLDEN_BLIMP}
      move={move}
      body={body}
      rigging={towLine}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={exitSeconds}
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
    >
      <mesh ref={grapple} geometry={BLIMP_GRAPPLE_GEO} material={BLIMP_CABLE_MAT} visible={false} userData={SEE_THROUGH} />
      <mesh ref={hook} geometry={BLIMP_HOOK_GEO} material={BLIMP_CABLE_MAT} visible={false} userData={SEE_THROUGH} />
    </BossBase>
  )
}
