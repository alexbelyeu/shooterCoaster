import { useRef, useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { TrackCurve } from './curves/TrackCurve'
import type { ArcTable } from './arcLength'
import { distanceAtT, facesBackAt } from './arcLength.hot'
import { TRACK_TUNNEL_EVENT, getTunnelDims } from './setPieces'
import { tunnelAt, tunnelDepth } from './tunnelRide.hot'
import { setRideBackwards, setRideProgress, setRideSeat } from './rideProgress.hot'
import { draggedFrames } from './rideDrag.hot'
import { curveTangentY, type RideSpeeds, type RideState } from './ridePhysics'
import { advanceRide, jumpRide, rideLaunches, rideOnLift, rideSpeedNorm, rideStartingAt, rideStepFrames, rideStopShare, rideTopShare, rideZone } from './ridePhysics.hot'
import { planFastestLeadT } from './rideV2'
import { e2eRideSeconds, e2eTour, isE2E, levelTimeStep } from '@/testing/e2eState'
import { useGameStore } from '@/store/useGameStore'
import { isBeforeGo } from '@/store/startPhase'
import { sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import WeaponViewModel from '@/combat/WeaponViewModel'
import {
  CAMERA_TRAUMA_EVENT, KILL_TRAUMA_MS, addTrauma, decayTrauma, effectiveShakeScale, killTrauma,
  rumbleAngles, shakeAngles, type ShakeAngles,
} from '@/combat/screenShake.hot'
import { useSettingsStore } from '@/store/useSettingsStore'
import { prefersReducedMotion, usePrefersReducedMotion } from '@/ui/reducedMotion'
import { BASE_VERTICAL_FOV, fovForAspect, fovWithSpeed } from './cameraFov.hot'
import WindStreaks, { type StreakDrive } from './WindStreaks'
import { streakOpacity, streakRate } from './windStreaks.hot'
import {
  LOOK_RESPONSE, createRigState, dipAmount, lateralAcceleration, resetRig, rigAngles,
  smoothingFactor, stepRig, triggerLaunch, verticalAcceleration, type RigAngles, type RigInput,
} from './cameraRig.hot'
import {
  introProgress, orbitPose, tourPose, type HeroShot,
} from './introCamera.hot'
import { introStartedAt, setCameraOffSeat } from '@/core/introShot'
import { buildIntroTour, type TourObstacle } from './introTour'
import { createSeatPose, seatPose } from './seatPose.hot'
import RideCar from './RideCar'
import { carDrop, carHeading } from './rideCar.hot'
import { comfortLook, createComfortHeading, resetComfortHeading, viewUp } from './comfortView.hot'
import { offRails, routeCurve, routeSpeedScale } from './mechanics.hot'
import { towOf } from './mechanics'
import { TOW_JOLT, towJolt, towSettle } from './towCatch.hot'
import type { PlacementBounds } from '@/entities/spawning/placementBounds'
import type { RideMechanic } from '@/types/level'

/** How far before its top speed the smoke's speed step drops the car, so it rides into it while the rig eases in. */
const E2E_FASTEST_LEAD_SECONDS = 1.5

interface CoasterCameraProps {
  curve: TrackCurve
  /** The curve's arc-length table (SceneManager's `trackTable`). */
  table: ArcTable
  /** `trackDimensions.trackScale`. */
  trackScale: number
  /** The level's ride (`ridePhysics.ts` `rideModel`). */
  speeds: RideSpeeds
  /** The track's special mechanics (#699): a drop track and a backwards stretch turn the seat, a junction's branch (#702) routes it. */
  mechanics?: readonly RideMechanic[]
  fov?: number
  near?: number
  far?: number
  heightOffset?: number
  enabled?: boolean
  /** The level's landmark: the intro's tour passes it, the results orbit it (#328). */
  hero: HeroShot
  /** Terrain as drawn. */
  groundFn: (x: number, z: number) => number
  /** An interior's walls: the tour and orbit stay inside them. */
  bounds?: PlacementBounds
  /** What stands tall in the world, for the tour to keep clear of (read once, only when a tour is built). */
  obstacles: () => readonly TourObstacle[]
}

const RAD_TO_DEG = 180 / Math.PI
const WORLD_UP = new THREE.Vector3(0, 1, 0)

/** Rides the track (port of Camera.js updateCamGame) with rotation-only weight from cameraRig.hot.ts; the mouse only aims. */
export default function CoasterCamera({
  curve,
  table,
  trackScale,
  speeds,
  mechanics,
  fov = BASE_VERTICAL_FOV,
  near = 1,
  far = 11000,
  heightOffset = 6,
  enabled = true,
  hero,
  groundFn,
  bounds,
  obstacles,
}: CoasterCameraProps) {
  const together = useGameStore((s) => s.runMode.mode === 'together')
  const { set } = useThree()
  const cameraRef = useRef<THREE.PerspectiveCamera>(null)
  const carRef = useRef<THREE.Mesh>(null)

  const ride = useRef<RideState>({ progress: 0, velocity: 0, time: 0 })
  /** The ride at the run's `runStartAt`, worked out once per start and ride model. */
  const start = useRef({ at: 0, speeds: null as RideSpeeds | null, ride: { progress: 0, velocity: 0, time: 0 } as RideState })
  const seat = useRef(createSeatPose())
  const _lookAt = useRef(new THREE.Vector3())
  const scratch = useRef({
    tangentBehind: new THREE.Vector3(),
    tangentAhead: new THREE.Vector3(),
    lookTarget: new THREE.Vector3(),
    rig: { lateral: 0, vertical: 0, speed: 0, speedNorm: 0, descent: 0, lifting: false } as RigInput,
    angles: { pitch: 0, yaw: 0, roll: 0 } as RigAngles,
    rumble: { pitch: 0, yaw: 0, roll: 0 } as ShakeAngles,
    comfortLook: new THREE.Vector3(),
  })
  const lookDir = useRef(new THREE.Vector3())
  /** Reduced camera motion's held heading (#1823). */
  const comfortHeading = useRef(createComfortHeading())
  const lookSnapped = useRef(false)
  const rig = useRef(createRigState())
  const streaks = useRef<StreakDrive>({ opacity: 0, time: 0 })
  const runId = useRef(-1)
  /** Waiting at the station last frame: the next playing frame is the launch. */
  const atStation = useRef(true)
  /** The v2 zone the car was in last frame, so entering a `launch` zone fires once. */
  const lastZone = useRef<ReturnType<typeof rideZone>>(null)
  const tunnelRamp = useMemo(() => getTunnelDims(trackScale).ramp, [trackScale])
  const tangentY = useMemo(() => curveTangentY(curve), [curve])
  const tow = useMemo(() => towOf(mechanics), [mechanics])
  /** The tunnel the car is in (-1: none), for `track:tunnel` enter / exit. */
  const tunnelIndex = useRef(-1)
  useEffect(() => {
    const testApi = window.__SC_TEST__
    if (!testApi) return
    testApi.tunnel.spans = (table.tunnels ?? []).map((span) => ({ from: table.t[span.from], to: table.t[span.to] }))
    testApi.rideFastest = speeds.plan ? planFastestLeadT(speeds.plan, E2E_FASTEST_LEAD_SECONDS) : null
  }, [table, speeds])
  useEffect(() => () => {
    if (tunnelIndex.current >= 0) eventBus.emit(TRACK_TUNNEL_EVENT, 'exit', tunnelIndex.current)
    tunnelIndex.current = -1
  }, [table])

  const heroGround = useMemo(() => hero.ground ?? groundFn(hero.x, hero.z), [hero, groundFn])
  // The results orbit circles where the landmark stands by the run's end (`HeroShot.results`).
  const orbit = useMemo(() => {
    const shot = hero.results ? { ...hero, ...hero.results, ground: undefined } : hero
    return { shot, ground: hero.results ? groundFn(shot.x, shot.z) : heroGround }
  }, [hero, heroGround, groundFn])
  const intro = useRef({
    anchor: new THREE.Vector3(),
    pos: new THREE.Vector3(),
    dir: new THREE.Vector3(),
    /** Seconds into the results orbit; -1 before it starts. */
    orbitSeconds: -1,
    orbitYaw: 0,
    /** The tour's distance off the seat on its last frame. */
    lastOffset: 0,
    wasTouring: false,
  })
  // The car waits at the start through the intro, so the tour lands on the track's start. Reduced motion never
  // plays it, so it isn't built (cold, but tens of ms on a phone); the smoke pins it, so `?e2e=1` always builds it.
  const reducedMotion = usePrefersReducedMotion()
  const tour = useMemo(
    () => (reducedMotion && !window.__SC_TEST__
      ? null
      : buildIntroTour({ curve, table, seatT: 0, eyeHeight: heightOffset, trackScale, hero, heroGround, ground: groundFn, bounds, obstacles: obstacles() })),
    [reducedMotion, curve, table, heightOffset, trackScale, hero, heroGround, groundFn, bounds, obstacles],
  )
  useEffect(() => {
    const testApi = window.__SC_TEST__
    if (testApi && tour) testApi.intro.marks = tour.marks
    if (!isE2E) return
    e2eTour.current = tour
    e2eTour.seatDir.copy(curve.getTangentAt(0))
    return () => {
      e2eTour.current = null
    }
  }, [tour, curve])
  useEffect(() => {
    intro.current.anchor.set(hero.x, heroGround + hero.focus, hero.z)
  }, [hero, heroGround])
  useEffect(() => () => setCameraOffSeat(false), [])

  // Rotation-only trauma from kills and `camera:trauma` world events (#65); see screenShake.hot.ts.
  const shake = useRef({ trauma: 0, decayMs: KILL_TRAUMA_MS, time: 0, seed: 0 })
  const _angles = useRef<ShakeAngles>({ pitch: 0, yaw: 0, roll: 0 })

  useEffect(() => {
    const add = (amount: number, durationMs?: number) => {
      const k = shake.current
      // Each shake its own wobble pattern, from a fixed sequence, not `Math.random`: the shake turns the view, so a
      // random one changed what the smoke's pacing run could see from run to run (#1107).
      if (k.trauma === 0) k.seed = (k.seed * 31 + 577) % 1000
      addTrauma(k, amount, durationMs)
    }
    const onKill = (data: unknown) =>
      add(killTrauma((data as { combo?: number } | undefined)?.combo ?? 1))
    const onTrauma = (amount: unknown, durationMs: unknown) =>
      add(Number(amount), typeof durationMs === 'number' ? durationMs : undefined)
    eventBus.on('enemy:killed', onKill)
    eventBus.on(CAMERA_TRAUMA_EVENT, onTrauma as (...args: unknown[]) => void)
    return () => {
      eventBus.off('enemy:killed', onKill)
      eventBus.off(CAMERA_TRAUMA_EVENT, onTrauma as (...args: unknown[]) => void)
    }
  }, [])

  // R3F only re-applies aspect when the canvas size changes, not when a new default camera mounts (#66).
  const size = useThree((s) => s.size)
  const effectiveFov = useRef(fov)
  useLayoutEffect(() => {
    const cam = cameraRef.current
    if (!cam || !enabled || size.width <= 0 || size.height <= 0) return
    const aspect = size.width / size.height
    effectiveFov.current = fovForAspect(fov, aspect)
    cam.aspect = aspect
    cam.fov = effectiveFov.current
    cam.near = near
    cam.far = far
    cam.updateProjectionMatrix()
  }, [size.width, size.height, enabled, fov, near, far])

  // Before any frame of the level: a passive effect can land frames after the enemies mount, and R3F's placeholder camera
  // then counted level 1's first balloons as seen, or not, by the runner's speed (#2527).
  useLayoutEffect(() => {
    if (cameraRef.current && enabled) set({ camera: cameraRef.current })
  }, [set, enabled])

  // The level's sound kit owns the ride's nodes; the ride only drives them.
  useEffect(() => () => {
    sfx().wind(0)
    sfx().chain(0)
  }, [])

  useFrame((_, delta) => {
    const cam = cameraRef.current
    if (!cam || !enabled) return
    const car = carRef.current
    if (car) car.visible = false

    // Slow-mo scales the ride, a pause holds it; the car waits at the start until GO, and on every new run.
    const store = useGameStore.getState()
    const testApi = window.__SC_TEST__
    const reducedMotion = prefersReducedMotion()
    const io = intro.current

    // Photo mode (#828): PhotoCamera has the camera; the ride's state is left as it was, so the seat comes back exactly.
    if (store.photo) {
      streaks.current.opacity = 0
      return
    }

    // Behind the results the camera leaves the seat and circles the landmark; reduced motion holds the last frame.
    if (store.phase === 'results') {
      setCameraOffSeat(!reducedMotion)
      streaks.current.opacity = 0
      sfx().wind(0)
      sfx().chain(0)
      if (reducedMotion) return
      if (io.orbitSeconds < 0) {
        io.orbitSeconds = 0
        io.orbitYaw = Math.atan2(cam.position.z - orbit.shot.z, cam.position.x - orbit.shot.x)
      } else io.orbitSeconds += delta
      orbitPose(orbit.shot, orbit.ground, io.orbitSeconds, io.orbitYaw, groundFn, bounds, io.pos, _lookAt.current)
      cam.position.copy(io.pos)
      cam.up.copy(WORLD_UP)
      cam.lookAt(_lookAt.current)
      if (Math.abs(cam.fov - effectiveFov.current) > 0.01) {
        cam.fov = effectiveFov.current
        cam.updateProjectionMatrix()
      }
      if (testApi) {
        testApi.intro.mode = 'orbit'
        testApi.intro.orbitSeconds = io.orbitSeconds
      }
      return
    }
    io.orbitSeconds = -1

    const phase = store.phase
    const beforeGo = isBeforeGo(phase)
    let jumped = beforeGo || !lookSnapped.current
    if (beforeGo || store.runId !== runId.current) {
      runId.current = store.runId
      const from = start.current
      if (from.at !== store.runStartAt || from.speeds !== speeds) {
        from.at = store.runStartAt
        from.speeds = speeds
        rideStartingAt(from.ride, tangentY, speeds, from.at)
      }
      ride.current.progress = from.ride.progress
      ride.current.velocity = from.ride.velocity
      ride.current.time = from.ride.time
      jumped = true
    }
    const frameDelta = beforeGo || phase === 'paused' ? 0 : delta

    if (testApi?.rideTo != null) {
      jumpRide(ride.current, speeds, testApi.rideTo)
      testApi.rideTo = null
      jumped = true
    }
    // Today's rule only: a v2 ride follows its plan, so the override has nothing to hold.
    if (testApi?.rideSpeed != null) {
      ride.current.velocity = speeds.min + Math.min(Math.max(testApi.rideSpeed, 0), 1) * (speeds.max - speeds.min)
      testApi.rideSpeed = null
    }
    // The smoke's `rideRate` rides a share of the level time instead, so its ride doesn't depend on the frame rate (#305).
    const e2eRide = e2eRideSeconds(frameDelta)
    // Under it the look, the rig and the shake follow the level time too: on the frame's own time the camera
    // turned into a bend late on a fast runner, and saw different enemies there than on a slow one (#469).
    const effectiveDelta = (e2eRide === null ? frameDelta : levelTimeStep(frameDelta)) * (store.timeScale ?? 1)
    if (testApi) testApi.rideClock += effectiveDelta
    const rideFrames = e2eRide === null ? rideStepFrames(speeds, effectiveDelta) : e2eRide * (store.timeScale ?? 1) * 60
    // A snag (level 8's creepers, `snags.hot.ts`) holds the ride back for a moment; the Medusa's broken stare lets it lurch on.
    advanceRide(ride.current, tangentY, speeds, draggedFrames(rideFrames, ride.current.time))
    const t = ride.current.progress
    setRideProgress(t)
    const dist = distanceAtT(table, t)
    const inTunnel = tunnelAt(table.tunnels, dist)
    if (inTunnel !== tunnelIndex.current) {
      if (tunnelIndex.current >= 0) eventBus.emit(TRACK_TUNNEL_EVENT, 'exit', tunnelIndex.current)
      if (inTunnel >= 0) eventBus.emit(TRACK_TUNNEL_EVENT, 'enter', inTunnel)
      tunnelIndex.current = inTunnel
    }
    const tunnel = tunnelDepth(table.tunnels, dist, tunnelRamp)

    const route = store.route
    const pose = seatPose(curve, table, t, trackScale, heightOffset, seat.current, mechanics, rideStopShare(ride.current, speeds), route)
    const settings = useSettingsStore.getState()
    const steady = settings.reducedCameraMotion
    // The tow's catch (#1888): the car drops on the line as it takes its weight and springs back; at its end it settles
    // onto the rails (#1890). Reduced camera motion keeps only the path's own motion.
    const jolt = tow && !steady ? towJolt((dist - tow.from * table.length) / tow.speed) + towSettle((dist - tow.to * table.length) / tow.speed) : 0
    if (jolt !== 0) pose.eye.addScaledVector(pose.up, -jolt * TOW_JOLT.depth * heightOffset)
    cam.position.copy(pose.eye)
    setRideSeat(pose.eye.x, pose.eye.z)
    setRideBackwards(facesBackAt(table, dist))
    const velocityNorm = rideSpeedNorm(ride.current, speeds)

    // Lateral acceleration from the tangents a few units either side of the car, measured along the track.
    const s = scratch.current
    const at = pose.samples
    // On a junction's branch (#702) the seat covers more track per t than the main curve's table says: scale by it.
    const seatCurve = routeCurve(curve, mechanics, route)
    const branchScale = routeSpeedScale(curve, seatCurve, t)
    const speed = ride.current.velocity * 60 * at.unitsPerT * branchScale
    const span = at.span * branchScale
    s.tangentBehind.copy(seatCurve.getTangentAt(at.behindT))
    s.tangentAhead.copy(seatCurve.getTangentAt(at.aheadT))
    const input = s.rig
    input.lateral = lateralAcceleration(pose.tangent, pose.up, s.tangentBehind, s.tangentAhead, span, speed)
    input.vertical = verticalAcceleration(pose.up, s.tangentBehind, s.tangentAhead, span, speed)
    input.speed = speed
    input.speedNorm = velocityNorm
    input.descent = -pose.tangent.y
    input.lifting = phase === 'playing' && rideOnLift(ride.current, speeds, pose.tangent.y)

    const dir = lookDir.current
    if (jumped) {
      dir.copy(pose.look)
      lookSnapped.current = true
      resetRig(rig.current)
    } else {
      dir.lerp(pose.look, smoothingFactor(effectiveDelta, LOOK_RESPONSE)).normalize()
    }
    // Reset while off too, so turning it on mid-ride starts from this look, not a stale heading.
    if (jumped || !steady) resetComfortHeading(comfortHeading.current)
    _lookAt.current.copy(pose.eye).add(steady ? comfortLook(dir, comfortHeading.current, s.comfortLook) : dir)
    // The view's up follows the rails' roll through an inversion (#698): no flip at the vertical, no gimbal snap.
    viewUp(pose.up, steady, cam.up)
    cam.lookAt(_lookAt.current)

    // GO, or a v2 ride's launch zone: the car is shoved (FOV kick, view tipped up) with the launch whoosh.
    const zone = rideZone(ride.current, speeds)
    if (phase === 'playing' && rideLaunches(atStation.current, zone, lastZone.current)) {
      triggerLaunch(rig.current)
      sfx().rideLaunch()
    }
    atStation.current = beforeGo
    lastZone.current = zone

    const motionScale = effectiveShakeScale(settings.screenShake, prefersReducedMotion(), steady)
    const r = stepRig(rig.current, input, effectiveDelta, trackScale)
    const view = rigAngles(r, s.angles)
    const roll = view.roll * motionScale
    const pitch = view.pitch * motionScale
    // The wheels' rumble, unloaded over an airtime crest.
    const rumble = rumbleAngles(r.speedNorm * (1 - 0.8 * r.airtime), r.time, motionScale, s.rumble)
    if (motionScale > 0) {
      cam.rotateX(pitch + rumble.pitch)
      cam.rotateY(view.yaw * motionScale + rumble.yaw)
      cam.rotateZ(roll + rumble.roll)
    }
    if (jolt !== 0) cam.rotateX(-jolt * TOW_JOLT.pitch * motionScale)

    const k = shake.current
    let traumaDeg = 0
    if (k.trauma > 0) {
      // Sample before decaying so even one very long frame shows the hit once.
      const a = shakeAngles(k.trauma, k.time, k.seed, motionScale, _angles.current)
      k.time += effectiveDelta
      decayTrauma(k, effectiveDelta * 1000)
      if (k.trauma === 0) k.time = 0
      cam.rotateX(a.pitch)
      cam.rotateY(a.yaw)
      cam.rotateZ(a.roll)
      traumaDeg = Math.max(Math.abs(a.pitch), Math.abs(a.yaw), Math.abs(a.roll)) * RAD_TO_DEG
    }

    const fov = fovWithSpeed(effectiveFov.current, r.speedNorm, motionScale, r.drop, tunnel, r.launch)
    const wind = streaks.current
    wind.opacity = streakOpacity(r.speedNorm, motionScale, tunnel)
    wind.time += effectiveDelta * streakRate(r.speedNorm, tunnel)
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }

    if (testApi) {
      const offset = cam.position.distanceTo(pose.eye)
      testApi.cameraTranslation.current = offset
      if (offset > testApi.cameraTranslation.max) testApi.cameraTranslation.max = offset
      testApi.cameraTrauma.current = traumaDeg
      if (traumaDeg > testApi.cameraTrauma.max) testApi.cameraTrauma.max = traumaDeg
      const w = testApi.cameraWeight
      w.roll = roll * RAD_TO_DEG
      w.pitch = pitch * RAD_TO_DEG
      w.fovKick = cam.fov - effectiveFov.current
      w.seatTilt = Math.acos(Math.min(Math.max(pose.up.y, -1), 1)) * RAD_TO_DEG
      w.maxRoll = Math.max(w.maxRoll, Math.abs(w.roll))
      w.maxPitch = Math.max(w.maxPitch, Math.abs(w.pitch))
      w.maxFovKick = Math.max(w.maxFovKick, w.fovKick)
      w.speed = r.speedNorm
      w.streaks = wind.opacity
      w.maxStreaks = Math.max(w.maxStreaks, wind.opacity)
      if (w.speed > w.peak.speed) {
        w.peak.speed = w.speed
        w.peak.streaks = wind.opacity
        w.peak.roll = Math.abs(w.roll)
      }
      const feel = w.feel
      feel.launch = r.launch
      feel.dip = dipAmount(r)
      feel.airtime = r.airtime
      feel.lift = r.lift
      feel.rumble = Math.max(Math.abs(rumble.pitch), Math.abs(rumble.roll)) * RAD_TO_DEG
      const peak = w.feelMax
      peak.launch = Math.max(peak.launch, feel.launch)
      peak.dip = Math.max(peak.dip, feel.dip)
      peak.airtime = Math.max(peak.airtime, feel.airtime)
      peak.lift = Math.max(peak.lift, feel.lift)
      peak.rumble = Math.max(peak.rumble, feel.rumble)
      testApi.tunnel.index = inTunnel
      testApi.tunnel.depth = tunnel
    }

    // Placed by the seat, not the camera, so the countdown's landing finds it standing in the station.
    if (car && (phase === 'countdown' || phase === 'playing' || phase === 'paused')) {
      car.visible = true
      carHeading(cam.quaternion, pose.look, pose.up, motionScale === 0, car.quaternion)
      car.position.set(0, -carDrop(cam.fov, cam.aspect) * trackScale, 0).applyQuaternion(car.quaternion).add(pose.eye)
    }

    // Through the intro (and the countdown over its end) the camera tours the level into the seat, landing on this
    // pose at GO (#328, #675); the loading screen hides it waiting at the reveal, so the intro's first frame is one
    // the level has drawn (#674).
    // `introAt` (e2e) pins it anywhere short of the results, so the smoke can shoot every level's tour.
    const pinned = testApi?.introAt ?? null
    const introNext = phase === 'loading' && !store.skipIntro
    // The countdown plays over the tour's last stretch while the intro's clock runs on (`COUNTDOWN_LEAD_SECONDS`).
    const startedAt = introStartedAt()
    const tourInCountdown = phase === 'countdown' && startedAt !== null
    const touring = tour !== null && (pinned != null || ((phase === 'intro' || introNext || tourInCountdown) && !reducedMotion))
    if (touring) {
      if (car && phase !== 'countdown') car.visible = false
      const progress = pinned ?? (startedAt === null ? 0 : introProgress((performance.now() - startedAt) / 1000))
      const bank = tourPose(tour, progress, pose.eye, dir, io.pos, io.dir)
      cam.position.copy(io.pos)
      _lookAt.current.copy(io.pos).add(io.dir)
      cam.up.copy(WORLD_UP)
      cam.lookAt(_lookAt.current)
      cam.rotateZ(bank)
      io.lastOffset = io.pos.distanceTo(pose.eye)
      if (testApi) {
        const t = testApi.intro
        t.mode = 'tour'
        t.progress = progress
        t.height = io.pos.y - pose.eye.y
        t.seatOffset = io.lastOffset
        t.seatAngle = io.dir.angleTo(dir) * RAD_TO_DEG
        s.lookTarget.copy(io.anchor).sub(io.pos)
        t.anchorAngle = io.dir.angleTo(s.lookTarget) * RAD_TO_DEG
        t.clearance = io.pos.y - groundFn(io.pos.x, io.pos.z)
      }
    } else {
      if (testApi) {
        if (io.wasTouring) testApi.intro.goOffset = io.lastOffset
        testApi.intro.mode = 'ride'
      }
    }
    io.wasTouring = touring
    setCameraOffSeat(touring && io.lastOffset > 0)

    // On the share of top speed, so the crawl (the gym never leaves it) still has wind and rumble.
    sfx().wind(rideTopShare(ride.current, speeds), !offRails(mechanics, dist, table.length))
    sfx().chain(r.lift > 0.5 && phase === 'playing' ? (store.timeScale ?? 1) : 0)
  })

  return (
    <>
      <perspectiveCamera ref={cameraRef}>
        <WindStreaks drive={streaks.current} />
        <WeaponViewModel />
        {together && <WeaponViewModel player={1} />}
      </perspectiveCamera>
      <RideCar ref={carRef} scale={trackScale} />
    </>
  )
}
