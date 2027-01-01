import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BALLOON_GEO } from '@/entities/enemies/SharedEnemyAssets'
import { fallOf, GOLDEN_TARGET_DEATH_STYLE, scaleDeathStyle } from '@/effects/deathStyles'
import { BLIMP_CRASH_DEATH_STYLE, PAPER } from '@/effects/worldDeathStyles/themePark'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { eventBus } from '@/core/EventBus'
import { isNarrow } from '@/track/cameraFov.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import BossBase, { type BossFrame, type BossHitEvent, type BossProps } from './BossBase'
import { currentPhase, isExposed, type WeakPointSpec } from './bossModel'
import { BLIMP_LAYOUT, GOLDEN_BLIMP } from './bossSpecs'
import {
  BLIMP_BALLOON_DARK_MAT, BLIMP_BALLOON_MAT, BLIMP_BULB_DARK_MAT, BLIMP_BULB_GEOS, BLIMP_BULB_LIT_MAT, BLIMP_BULLSEYE_GEO, BLIMP_BULLSEYE_MAT, BLIMP_HATCH_DOOR_GEO, BLIMP_HATCH_HINGE_Z, TARGET_RADIUS, TARGET_Y, BLIMP_CABLE_GEO, BLIMP_CABLE_MAT, BLIMP_CELL_GEO, BLIMP_GONDOLA_EXPOSED_MAT, BLIMP_GONDOLA_GEO,
  BLIMP_GONDOLA_MAT, BLIMP_GRAPPLE_GEO, BLIMP_HOOK_GEO, BLIMP_HULL_GEO, BLIMP_HULL_MAT, BLIMP_PROP_AT, BLIMP_PROP_GEO,
} from './blimpAssets'
import { flatForward, leadHeading } from './bossAim.hot'
import { BLIMP_NIGHT, hatchShut, hatchSwing, hatchTell, lampAt, lampHome, lampLights, lampOnLine, litTau, litX, towStage, waitsForTow } from './blimpMotion.hot'
import { BALLOONS_X, BLIMP_HOVER, balloonsLeftX, flyHeight, hoverAnchor, hullFloor, lineEndX, towCentre, type BlimpPose } from './blimpFlight.hot'
import { BLIMP_TOW as TOW, BELLY_DOWN, BLIMP_HANDOFF, BLIMP_HEADING, SEE_THROUGH, crashDrift, crippledDrop, crippledPitch, flyBeat, grappleReach, hangGrapple, prizeHold, towAnchor, whipProgress } from './blimpTow.hot'
import { BLIMP_CRASH_EVENT, BLIMP_GRAPPLE_EVENT, BLIMP_HATCH_EVENT, BLIMP_RELEASE_EVENT, BLIMP_SET_DOWN_EVENT } from '@/track/towCatch.hot'

const FALL_ACCEL = 90
const FALL_PITCH = 0.5
const EXIT_SECONDS = 3.5
/** Down on the ground it deflates to `FLAT` of its height over this, behind a burst of dust, and is gone. */
const DEFLATE_SECONDS = 0.8
/** A blimp that crashed off the tow lies deflated beside the track this much longer, in the rider's view (#1890). */
const WRECK_SECONDS = 2
const FLAT = 0.3
/** The crash's burst at the hull's middle, on top of its dust (#1890). */
const CRASH_BURST = fallOf(PAPER, 0.6)
/** Propeller, radians a second; it winds down once the blimp is beaten. */
const PROP_SPIN = 14
const { hullX, hullRx, hullR } = BLIMP_LAYOUT
const DUST_AT = [hullX - hullRx * 0.6, hullX, hullX + hullRx * 0.6] as const
/** Where the two gas cells start in `BossState.hp` and the spec's weak points: after the balloons. */
const CELLS_AT = BLIMP_LAYOUT.balloons.length
/**
 * Shown as its line comes down to the car (`BLIMP_TOW.shows`), the gondola only once it has it (`waitsForTow`), so phase 1
 * can't be beaten before the tow. The gondola is not in it: its hatch decides its retraction, and two calls a frame
 * disagreeing would commit a React render on every frame.
 */
const TOW_POINTS = GOLDEN_BLIMP.weakPoints.slice(CELLS_AT, CELLS_AT + 2).map((w) => w.id)

const _fwd = new THREE.Vector3()
const _anchor = new THREE.Vector3()
const _towAnchor = new THREE.Vector3()
const _camPos = new THREE.Vector3()
const _look = new THREE.Vector3()
const _dust = new THREE.Vector3()

/** Radians the hatch's doors swing out to. */
const DOOR_OPEN = 1.9
/** The marquee bulbs' chase in the tell, steps a second. */
const CHASE_RATE = 10
/** A hit on the open gondola jolts it this much bigger, easing back at this rate a second. */
const JOLT = 0.18
const JOLT_RATE = 14
const GONDOLA_HIT_BURST = scaleDeathStyle(GOLDEN_TARGET_DEATH_STYLE, 1.6)

/** The night's lamp runs this far over its balloons' middles. */
const LAMP_OVER = 85

/**
 * Theme Park finale: pop its five towed balloons as it weaves (by night only where its lamp lights them, `BLIMP_NIGHT`); then, on a track with a tow, it grapples the car and carries
 * it, its two gas cells and the gondola (through its hatch's windows) shown from below until it sags on the cable; unbeaten at the tow's end it leads the car home, still there to be shot.
 */
export default function GoldenBlimp(props: BossProps) {
  const { id, groundFn, tow, track } = props
  const prop = useRef<THREE.Mesh>(null)
  const grapple = useRef<THREE.Mesh>(null)
  const hook = useRef<THREE.Mesh>(null)
  const gondola = useRef<THREE.Group>(null)
  const doorL = useRef<THREE.Mesh>(null)
  const doorR = useRef<THREE.Mesh>(null)
  const bulbsA = useRef<THREE.Mesh>(null)
  const bulbsB = useRef<THREE.Mesh>(null)
  const lamp = useRef<THREE.Mesh>(null)

  const { move, exitSeconds, onHit } = useMemo(() => {
    let placed = false
    const h = { x: 0, z: 0, rate: 0, lastX: 0, lastZ: 0 }
    let fallSpeed = 0
    let exposedAt = -1
    /** Whether it waits for the tow (`waitsForTow`), and whether the car has reached it. */
    let waits = false
    let towed = false
    let heldOn = false
    /** Its age as it set the car down on the rails at the tow's end and as it let go (#1890); -1 until then. */
    let setDownAt = -1
    let releasedAt = -1
    /** Where it began to fall and the rider's heading then (x, z), for a towed blimp's crash beside the track. */
    let fallX = 0
    let fallZ = 0
    let headX = 0
    let headZ = 0
    /** 0 hovering as before the tow, 1 on its anchor. */
    let blend = 0
    /** Local x it centres in the rider's view on the tow, and on its crossing before it (`balloonsLeftX`). */
    let centre = BALLOONS_X
    let hoverCentre = 0
    /** How far down it is for the set-down (`BELLY_DOWN`), and its turn and lean there. */
    let low = 0
    let veer = 0
    let lean = 0
    /** Seconds after its defeat it started to fall, and it touched the ground; -1 until then. */
    let fallFrom = -1
    let landedAt = -1
    const pose: BlimpPose = { x: 0, z: 0, rx: 1, rz: 0, lean: 0, roll: 0, squash: 1, hp: [] }
    /** Last frame's x, z give its velocity for the floor's lead. */
    let lastX = 0
    let lastZ = 0
    /** The hatch as last told (`BLIMP_HATCH_EVENT`), and the gondola's last hit. */
    let wasShut = true
    let hitPending = false
    let hitAt = -Infinity
    /** By night, the balloons the lamp has left dark. */
    const dark = BLIMP_LAYOUT.balloons.map(() => false)
    let lampCalled = false
    let lampNow = 0

    const land = (root: THREE.Object3D, sinceDefeat: number) => {
      landedAt = sinceDefeat
      fallSpeed = 0
      root.updateMatrixWorld()
      for (const x of DUST_AT) getExplosionPool()?.explode(root.localToWorld(_dust.set(x, -hullR, 0)), BLIMP_CRASH_DEATH_STYLE)
      getExplosionPool()?.explode(root.localToWorld(_dust.set(hullX, 0, 0)), CRASH_BURST)
      eventBus.emit(BLIMP_CRASH_EVENT, _dust)
    }

    const move = ({ root, parts, camera, state, retract, dt, age, sinceDefeat, night }: BossFrame) => {
      const t = rideProgress()
      if (tow && !placed) waits = waitsForTow(t, tow.from, tow.to, TOW.reach / track.length)
      const stage = tow && waits ? towStage(t, tow.from, tow.to, TOW.holdOn / track.length) : 'before'
      if (stage === 'carried' && !towed) {
        towed = true
        if (placed) eventBus.emit(BLIMP_GRAPPLE_EVENT)
      }
      if (stage !== 'before' && !heldOn && sinceDefeat < 0) {
        heldOn = true
        eventBus.emit('wave:incoming', 'Hold on!')
      }
      // At the tow's end it sets the car down on the rails, holds it a moment and lets go, its line whipping away (#1890).
      if (stage === 'after' && towed && setDownAt < 0) {
        setDownAt = age
        eventBus.emit(BLIMP_SET_DOWN_EVENT)
      }
      const whip = setDownAt < 0 ? 0 : whipProgress(age - setDownAt)
      if (whip > 0 && releasedAt < 0) {
        releasedAt = age
        eventBus.emit(BLIMP_RELEASE_EVENT)
      }
      const onCable = stage === 'carried' || (setDownAt >= 0 && releasedAt < 0)
      // Coming up to the set-down it comes down low, in the view the drop pitches down.
      const settling = !!tow && towed && (setDownAt >= 0 || t > tow.to - BLIMP_HANDOFF.lowers / track.length)
      // Let go unbeaten, it leads the car home on its tow place, there to be shot to the last second (#3024).
      const leading = releasedAt >= 0 && sinceDefeat < 0
      const carrying = stage === 'holdOn' || onCable || leading
      if (sinceDefeat >= 0 && fallFrom < 0 && !onCable) fallFrom = sinceDefeat
      const sinceFall = fallFrom < 0 ? -1 : sinceDefeat - fallFrom

      flatForward(camera, _fwd)
      leadHeading(h, _fwd.x, _fwd.z, dt, !placed, BLIMP_HEADING)
      pose.hp = state.hp
      const towing = currentPhase(state) === 0
      camera.getWorldPosition(_camPos)
      const towShare = tow && towed ? (t - tow.from) / (tow.to - tow.from) : 0
      const count = BLIMP_LAYOUT.balloons.length
      lampNow = towShare > BLIMP_NIGHT.homeFrom ? lampHome(lampNow, dt, count) : lampAt(age, count)
      const narrow = isNarrow(camera)
      const balloonsX = night && narrow && !settling ? litX(lampNow, state.hp, BLIMP_LAYOUT.balloons) : narrow || settling ? lineEndX(state.hp, settling) : balloonsLeftX(state.hp)
      hoverCentre = placed ? hoverCentre + (balloonsX - hoverCentre) * (1 - Math.exp(-dt / BLIMP_HOVER.followTau)) : balloonsX
      _anchor.y = hoverAnchor(pose, _camPos.x, _camPos.y, _camPos.z, h.x, h.z, age, groundFn, hoverCentre)
      _anchor.x = pose.x
      _anchor.z = pose.z
      // Summoned on the tow or its "Hold on!", it is already on its tow place.
      if (!placed && carrying) blend = 1
      blend += ((carrying ? 1 : 0) - blend) * (1 - Math.exp(-dt / TOW.blendTau))
      let turn = 0
      if (blend > 0.001) {
        const wanted = towCentre(towing ? balloonsX : null, narrow, settling)
        const tau = night && narrow && towing ? litTau(centre, wanted, TOW.blendTau) : TOW.blendTau
        centre += (wanted - centre) * (1 - Math.exp(-dt / tau))
        towAnchor(_towAnchor, _camPos, h.x, h.z, camera.getWorldDirection(_look), centre)
        // It fights to shake the car off, until it is beaten (#2359); beaten or not, it sets the car down low.
        const ease = 1 - Math.exp(-dt / TOW.blendTau)
        low += ((settling ? 1 : 0) - low) * ease
        veer += ((settling && !towing ? BELLY_DOWN.turn : 0) - veer) * ease
        lean += ((settling && sinceFall < 0 ? BELLY_DOWN.lean : 0) - lean) * ease
        if (towed) turn = flyBeat(_towAnchor, towShare, Math.exp(-Math.max(0, sinceDefeat) / TOW.blendTau), h.x, h.z, centre, low, veer)
        if (sinceDefeat >= 0) _towAnchor.y -= crippledDrop(sinceDefeat)
        _anchor.lerp(_towAnchor, blend)
      }

      root.rotation.order = 'YXZ'
      root.rotation.y = Math.atan2(-h.x, -h.z) + turn
      pose.rx = Math.cos(root.rotation.y)
      pose.rz = -Math.sin(root.rotation.y)
      root.rotation.x = Math.sin(age * 0.5) * 0.03 + lean
      // Beaten, its nose goes over at once and it rocks on the cable (`crippledPitch`); it falls from that pitch at the rails.
      const sag = sinceDefeat < 0 ? 0 : crippledPitch(sinceDefeat) + (sinceFall < 0 ? Math.sin(age * 5) * 0.05 * Math.exp(-sinceDefeat) : 0)
      root.rotation.z = sinceDefeat < 0 ? Math.sin(age * 0.7) * 0.03 : -Math.min(FALL_PITCH, sag + Math.max(0, sinceFall) * 0.25)
      pose.lean = root.rotation.x
      pose.roll = root.rotation.z
      pose.squash = landedAt < 0 ? 1 : 1 - (1 - FLAT) * Math.min(1, (sinceDefeat - landedAt) / DEFLATE_SECONDS)
      root.scale.y = pose.squash

      const k = 1 - Math.exp(-dt / (carrying ? TOW.blendTau : BLIMP_HOVER.followTau))
      if (!placed) {
        root.position.copy(_anchor)
        lastX = _anchor.x
        lastZ = _anchor.z
        placed = true
      }
      if (sinceFall < 0) {
        root.position.x = _anchor.x
        root.position.z = _anchor.z
        fallX = _anchor.x
        fallZ = _anchor.z
        headX = h.x
        headZ = h.z
      } else if (towed) {
        // Let go of the car, it drifts on ahead as it falls (`BLIMP_HANDOFF`).
        const drift = crashDrift(sinceFall) * BLIMP_HANDOFF.on
        root.position.x = fallX + headX * drift
        root.position.z = fallZ + headZ * drift
      } else {
        root.position.x += (_anchor.x - root.position.x) * k
        root.position.z += (_anchor.z - root.position.z) * k
      }
      pose.x = root.position.x
      pose.z = root.position.z
      const vx = dt > 0 ? (pose.x - lastX) / dt : 0
      const vz = dt > 0 ? (pose.z - lastZ) / dt : 0
      lastX = pose.x
      lastZ = pose.z
      if (sinceFall < 0) {
        root.position.y = flyHeight(root.position.y, _anchor.y, k, groundFn, pose, vx, vz, settling ? BLIMP_HANDOFF.clearance : undefined)
      } else {
        fallSpeed += FALL_ACCEL * dt
        const ground = hullFloor(groundFn, pose, 0)
        root.position.y = Math.max(ground, root.position.y - fallSpeed * dt)
        if (landedAt < 0 && root.position.y <= ground) land(root, sinceDefeat)
      }

      // Its line drops to the car through the "Hold on!" and takes it as the rails end (#1888).
      const reach = tow && (stage === 'holdOn' || stage === 'carried' || setDownAt >= 0) ? grappleReach(t, tow.from, TOW.drop / track.length) : 0
      if (grapple.current && hook.current) hangGrapple(grapple.current, hook.current, root, _camPos, h.x, h.z, tow?.cable ?? 0, reach, whip)

      for (let i = 0; i < GOLDEN_BLIMP.weakPoints.length; i++) {
        const w = GOLDEN_BLIMP.weakPoints[i]
        const part = parts.get(w.id)
        if (part && w.phase === 0) part.position.y = w.offset[1] + Math.sin(age * 1.7 + i * 1.3) * 6
      }
      if (night && lamp.current) {
        const balloons = BLIMP_LAYOUT.balloons
        lamp.current.visible = towing
        lamp.current.position.set(lampOnLine(0, lampNow, balloons), lampOnLine(1, lampNow, balloons) + LAMP_OVER, 0)
        if (!lampCalled) {
          lampCalled = true
          eventBus.emit('wave:announce', BLIMP_NIGHT.label, 'line')
        }
        for (let i = 0; i < balloons.length; i++) {
          const shut = state.hp[i] > 0 && !lampLights(i, lampNow, state.hp, balloons.length)
          if (shut === dark[i]) continue
          dark[i] = shut
          const w = GOLDEN_BLIMP.weakPoints[i]
          retract(w.id, shut)
          const mesh = parts.get(w.id)?.children[0] as THREE.Mesh | undefined
          if (mesh) mesh.material = shut ? BLIMP_BALLOON_DARK_MAT : BLIMP_BALLOON_MAT
        }
      }
      // Beaten, the propeller winds down.
      if (prop.current) prop.current.rotation.x += PROP_SPIN * dt * Math.max(0, 1 - Math.max(0, sinceDefeat) / EXIT_SECONDS)
      // Its balloons gone and the car on its cable, the gondola's hatch opens and shuts on its beat until the blimp falls.
      const waiting = waits && !towed && sinceDefeat < 0
      for (let i = 0; i < TOW_POINTS.length; i++) retract(TOW_POINTS[i], waiting && reach < TOW.shows)
      if (sinceDefeat < 0 && !waiting && exposedAt < 0 && currentPhase(state) === 1) exposedAt = age
      const hatchLive = !waiting && sinceDefeat < 0 && exposedAt >= 0
      // With the last gas cell its hatch bursts open for good (#2359): its last hits are never kept waiting behind the doors.
      const sinceExposed = state.hp[CELLS_AT] + state.hp[CELLS_AT + 1] > 0 ? age - exposedAt : 0
      const shut = waiting || (hatchLive && hatchShut(sinceExposed))
      retract('gondola', shut)
      if (isExposed(state, 'gondola')) BLIMP_GONDOLA_EXPOSED_MAT.emissiveIntensity = 1 + 0.6 * Math.sin(age * 7)
      prizeHold.root = root
      prizeHold.beaten = sinceDefeat >= 0
      prizeHold.since = hatchLive ? age - exposedAt : -1
      if (hatchLive && shut !== wasShut) {
        wasShut = shut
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
      if (hitPending) {
        hitPending = false
        hitAt = age
      }
      if (gondola.current) gondola.current.scale.setScalar(1 + JOLT * Math.exp(-(age - hitAt) * JOLT_RATE))
    }

    const exitSeconds = () =>
      (fallFrom < 0 ? Infinity : Math.min(fallFrom + EXIT_SECONDS, landedAt < 0 ? Infinity : landedAt + DEFLATE_SECONDS) + (towed ? WRECK_SECONDS : 0))

    // A hit on the open target: the hidden golden target's gold sparks, and the gondola jolts (#1889).
    const onHit = (e: unknown) => {
      const hit = e as BossHitEvent
      if (hit.id !== id || hit.weakPoint !== 'gondola' || hit.destroyed) return
      hitPending = true
      getExplosionPool()?.explode(hit.position, GONDOLA_HIT_BURST)
    }
    return { move, exitSeconds, onHit }
  }, [groundFn, id, tow, track])

  useEffect(() => {
    eventBus.on('boss:hit', onHit)
    return () => {
      eventBus.off('boss:hit', onHit)
      prizeHold.root = null
    }
  }, [onHit])

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    const material = exposed ? BLIMP_GONDOLA_EXPOSED_MAT : BLIMP_GONDOLA_MAT
    if (w.id === 'gondola') {
      return (
        <group ref={gondola}>
          <mesh geometry={BLIMP_GONDOLA_GEO} material={material} />
          <mesh geometry={BLIMP_BULLSEYE_GEO} material={BLIMP_BULLSEYE_MAT} />
          <mesh ref={doorL} geometry={BLIMP_HATCH_DOOR_GEO} material={BLIMP_GONDOLA_MAT} position={[-TARGET_RADIUS, TARGET_Y, BLIMP_HATCH_HINGE_Z]} />
          <mesh ref={doorR} geometry={BLIMP_HATCH_DOOR_GEO} material={BLIMP_GONDOLA_MAT} position={[TARGET_RADIUS, TARGET_Y, BLIMP_HATCH_HINGE_Z]} rotation-y={Math.PI} />
          <mesh ref={bulbsA} geometry={BLIMP_BULB_GEOS[0]} material={BLIMP_BULB_DARK_MAT} />
          <mesh ref={bulbsB} geometry={BLIMP_BULB_GEOS[1]} material={BLIMP_BULB_DARK_MAT} />
        </group>
      )
    }
    if (w.phase === 1) return <mesh geometry={BLIMP_CELL_GEO} material={material} />
    return <mesh geometry={BALLOON_GEO} material={BLIMP_BALLOON_MAT} scale={BLIMP_LAYOUT.balloonScale} />
  }, [])

  const rigging = (
    <>
      <mesh geometry={BLIMP_CABLE_GEO} material={BLIMP_CABLE_MAT} userData={SEE_THROUGH} />
      <mesh ref={lamp} geometry={BALLOON_GEO} material={BLIMP_BULB_LIT_MAT} scale={0.6} visible={false} userData={SEE_THROUGH} />
    </>
  )

  const body = (
    <>
      <mesh geometry={BLIMP_HULL_GEO} material={BLIMP_HULL_MAT} />
      <mesh ref={prop} geometry={BLIMP_PROP_GEO} material={BLIMP_HULL_MAT} position={BLIMP_PROP_AT} />
    </>
  )

  return (
    <BossBase
      {...props}
      spec={GOLDEN_BLIMP}
      move={move}
      body={body}
      rigging={rigging}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={exitSeconds}
      defeatBurst={PAPER}
    >
      <mesh ref={grapple} geometry={BLIMP_GRAPPLE_GEO} material={BLIMP_CABLE_MAT} visible={false} userData={SEE_THROUGH} />
      <mesh ref={hook} geometry={BLIMP_HOOK_GEO} material={BLIMP_CABLE_MAT} visible={false} userData={SEE_THROUGH} />
    </BossBase>
  )
}
