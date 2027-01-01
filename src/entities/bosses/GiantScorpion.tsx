import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import type { HeightFunction } from '@/utils/terrainNoise'
import { encore } from '@/levels/environments/biomes/desert/encore'
import { SAND_BURST_DEATH_STYLE, SCORPION_SHARD_DEATH_STYLE } from '@/effects/worldDeathStyles/desert'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { desertObstacles, layoutDesert } from '@/levels/environments/biomes/desert/desertLayout'
import { JETTY, jettyScreens, layoutJetties, PLOUGHING } from '@/levels/environments/biomes/desert/city'
import { jettyHides } from '@/levels/environments/biomes/desert/city.hot'
import { SINKHOLE_HOLE } from '@/levels/environments/biomes/desert/sandRipples'
import { rideProgress } from '@/track/rideProgress.hot'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { setLimb } from './bossLimbs'
import { groundBurst } from './groundBurst'
import { currentPhase, type WeakPointSpec } from './bossModel'
import { GIANT_SCORPION } from './bossSpecs'
import {
  SCORPION_BODY_GEO, SCORPION_CLAW_GEO, SCORPION_FEMUR_GEO, SCORPION_FINGER_GEO, SCORPION_FINGER_HINGE, SCORPION_GLOW_GEO, SCORPION_GLOW_MAT,
  SCORPION_LIMB_MAT, SCORPION_MOUND_GEO, SCORPION_MOUND_MAT, SCORPION_SHELL_MAT, SCORPION_STINGER_EXPOSED_MAT,
  SCORPION_STINGER_GEO, SCORPION_STINGER_MAT, SCORPION_TAIL_MAT, SCORPION_TAIL_SEGMENT_GEO, SCORPION_TIBIA_GEO, SCORPION_VENOM_GEO, SCORPION_VENOM_MAT,
} from './giantScorpionAssets'
import {
  SCORPION_BODY, SCORPION_RISE, firstSlot, lungeAmount, lungeImpactBetween, scorpionPartShut, pickPerch, riseOffset, firstRiseHeld,
  ACROSS_YAW, pivotOnLook, roomAcross, carryWithLook, easeTurn, strikeClock, SCORPION_NIGHT, tailGlow, STRIKE_HOLD, STRIKE_WINDOW, venomEbb, windupDue, STAND, standOnLook, OPEN_UP, openPartY, type Stand, type Perch, type PerchInput, type RiderView,
} from './scorpionMotion.hot'
import { advanceGait, createTailPose, faceYaw, footStep, layTail, standGround, type FootStep } from './scorpionGait.hot'
import { SCORPION_TAIL } from './bossBodies'
import { aimAtRider, lookSlope, pointInFrame, riderLook } from './bossAim.hot'
import { isNarrow } from '@/track/cameraFov.hot'
import { approachAngle, smooth } from './bossCycle.hot'
import { breachLift, FALL, firstHole, FUNNEL_PITCH, fallLift, fallPitch, holeHarm, HOLES, PLOUGH, PLOUGH_HARM, ploughSpare, SINKHOLE, sinkDepth, sinkholeHeight, sinkholeOpen, sinkholePerch } from './scorpionSinkhole'
import { useDispose } from '../../levels/environments/shared/useDispose'

const B = SCORPION_BODY
const T = SCORPION_TAIL
const TAIL_IDS = Array.from({ length: T.segments }, (_, i) => `tail-${i}`)
/** Following a perch beside the ride (`STAND.followTau` on the rider's look). */
const FOLLOW_TAU = 1
const TURN_TAU = 0.6
/** The light its broken tail (`tailGlow`) throws on the night sky until `lingerS` into its furrow, and again from the sinkhole (#3154, #3246), ebbing and swelling (`venomEbb`, #3300): lit sand instead left an upright phone one long still picture. */
const VENOM = { beyond: 1500, up: 700, radius: 2600, tau: 0.3, lingerS: 1.5 } as const
/** Turned this much from the rider towards its heading: a three-quarter view of claws and tail. */
const FACE_BLEND = 0.35
const MOUND_RADIUS = 300
const MOUND_HEIGHT = 90
const MOUND_SETTLE = 120
const PUFF_EVERY_S = 0.6
const STINGER_REACH = 150
const RISE_TRAUMA = [0.35, 500] as const
const LUNGE_TRAUMA = [0.3, 350] as const
const DEFEAT_TRAUMA = [0.7, 900] as const

const _cam = new THREE.Vector3()
const _p = new THREE.Vector3()

/** A perch it can burst out on: its open parts over `x`, `z` (`openX`, `openZ` off its body) and, `whole`, its raised stinger too well inside the rider's frame,
 * no dune between, nor (`jetties` given) a jetty (#2973) or the station (#3032). */
const SEEN_NDC = 0.75
const STINGER_HEIGHT = 480
/** No weak point in the frame this long, it burrows and bursts out again in it. */
const BURROW_AFTER_S = 0.5
const WEAK_POINT_NDC = 0.9
function inFrame(camera: THREE.Camera, groundFn: HeightFunction, jetties: readonly THREE.Matrix4[] | null, x: number, z: number, openX: number, openZ: number, whole: boolean): boolean {
  const ground = groundFn(x, z)
  _spot.set(x, openPartY(ground, groundFn(x - openX, z - openZ)), z)
  if (!pointInFrame(camera, _cam, groundFn, _spot.x, _spot.y, _spot.z, SEEN_NDC)) return false
  const narrow = isNarrow(camera)
  if (jetties && (narrow || rideProgress() >= STAND.jettiesFrom) && jettyHides(jetties, JETTY, _cam, _spot, STAND.jettyMargin)) return false
  if (jetties && narrow && rideProgress() >= STAND.stationFrom && behindStation(x - _cam.x, z - _cam.z)) return false
  return !whole || pointInFrame(camera, _cam, groundFn, x, ground + STINGER_HEIGHT, z, SEEN_NDC)
}

/** Whether a spot (`dx`, `dz`) from the rider is behind the station at the end of the straight home. */
function behindStation(dx: number, dz: number): boolean {
  return Math.abs(dz * riderLook.x - dx * riderLook.z) < STAND.stationSide * (dx * riderLook.x + dz * riderLook.z)
}

const _spot = new THREE.Vector3()
const _wp = new THREE.Vector3()

const partAt = ({ parts, state }: BossFrame, i: number) => parts.get(state.spec.weakPoints[i].id)?.getWorldPosition(_wp)

/** A live tail segment in the middle of the rider's view, no dune between; true when tail and claws no longer take turns. */
function tailAimed(camera: THREE.Camera, groundFn: HeightFunction, frame: BossFrame): boolean {
  const { state } = frame
  const wps = state.spec.weakPoints
  let claws = false
  let tail = false
  let aimed = false
  for (let i = 0; i < wps.length; i++) {
    if (state.hp[i] <= 0) continue
    claws ||= wps[i].id.startsWith('claw')
    if (!wps[i].id.startsWith('tail')) continue
    tail = true
    if (!partAt(frame, i)) continue
    aimed ||= pointInFrame(camera, _cam, groundFn, _wp.x, _wp.y, _wp.z, STRIKE_HOLD.ndc)
  }
  return !claws || !tail || aimed
}

/**
 * In the sinkhole its stub stands `STUB_RISE` over the throat's sand, above the ground round the funnel so a sight line
 * over the near rim reaches it; the body is pitched head down (`FUNNEL_PITCH`, about its own lateral axis) and buried
 * under the near wall, towards the rider. `FUNNEL_TAIL` is the stub's place on the pitched body: [up, back].
 */
const STUB_RISE = 150
const FUNNEL_TAIL = [
  B.tailBase[0] * Math.cos(FUNNEL_PITCH) - B.tailBase[1] * Math.sin(FUNNEL_PITCH),
  B.tailBase[1] * Math.cos(FUNNEL_PITCH) + B.tailBase[0] * Math.sin(FUNNEL_PITCH),
] as const
const POUR_EVERY_S = 0.25
const FUNNEL_RINGS = 16
const FUNNEL_SEGMENTS = 40

interface Funnel {
  geo: THREE.BufferGeometry
  ground: Float32Array
  radius: Float32Array
}

/** The sinkhole's funnel (#1365): rings out to its lip round its own centre, seated by `seatFunnel`, laid by `layFunnel`; deeper sand is darker. */
function buildFunnel(): Funnel {
  const outer = SINKHOLE.radius + SINKHOLE.lip
  const geo = new THREE.RingGeometry(0, outer, FUNNEL_SEGMENTS, FUNNEL_RINGS).rotateX(-Math.PI / 2)
  const count = geo.attributes.position.count
  const radius = new Float32Array(count)
  const colors: number[] = []
  const rim = new THREE.Color('#b08e54')
  const throat = new THREE.Color('#5e4526')
  const c = new THREE.Color()
  for (let v = 0; v < count; v++) {
    radius[v] = (outer * Math.floor(v / (FUNNEL_SEGMENTS + 1))) / FUNNEL_RINGS
    c.lerpColors(throat, rim, Math.min(1, radius[v] / SINKHOLE.radius) ** 0.7).toArray(colors, v * 3)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return { geo, ground: new Float32Array(count), radius }
}

/** Puts the funnel on the ground drawn at `hole`. */
function seatFunnel(mesh: THREE.Mesh, { geo, ground }: Funnel, groundFn: HeightFunction, hole: { x: number; z: number }) {
  const pos = geo.attributes.position
  mesh.position.set(hole.x, 0, hole.z)
  for (let v = 0; v < ground.length; v++) ground[v] = groundFn(hole.x + pos.getX(v), hole.z + pos.getZ(v))
}

/** The funnel `open` 0..1; its outer ring (height 0) tucked just under the ground round the hole. */
function layFunnel({ geo, ground, radius }: Funnel, open: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let v = 0; v < ground.length; v++) pos.setY(v, ground[v] + (sinkholeHeight(radius[v], open) || -2))
  pos.needsUpdate = true
}

function layMound(mound: THREE.Mesh, height: number, radius = MOUND_RADIUS) {
  mound.visible = height > 0
  mound.scale.set(radius, Math.max(height, 1e-3), radius)
}

const sandBurst = (x: number, y: number, z: number, trauma?: readonly [number, number]) => groundBurst(SAND_BURST_DEATH_STYLE, x, y, z, trauma)

/** Desert finale: break both claws and the four tail segments, then the stinger in the sinkhole. */
export default function GiantScorpion(props: BossProps) {
  const { track, groundFn } = props
  const camera = useThree((s) => s.camera)
  const limbsRef = useRef<THREE.Group>(null)
  const moundRef = useRef<THREE.Mesh>(null)
  const funnelRef = useRef<THREE.Mesh>(null)
  const venomRef = useRef<THREE.Mesh>(null)
  const funnel = useMemo(buildFunnel, [])
  useDispose(funnel.geo)
  useEffect(
    () => () => {
      SINKHOLE_HOLE.value.set(0, 0, 0)
      PLOUGHING.x = Infinity
    },
    [],
  )

  /** Its claws' moving fingers, by weak point. */
  const fingers = useRef(new Map<string, THREE.Mesh>())

  const { move, tell } = useMemo(() => {
    const input: PerchInput = {
      index: buildTrackIndex(track),
      avoid: desertObstacles(layoutDesert(groundFn, track).mesas),
      camera: { x: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
    }
    /** For `standOnLook`: only spots in the frame, seen over the dunes. */
    const jetties = jettyScreens(layoutJetties(track))
    const seenInput: PerchInput = { ...input, seen: (x, z, whole = false) => (
      whole && isNarrow(camera) ? everyPartInFrame(x - openX, z - openZ) : inFrame(camera, groundFn, behindTown ? null : jetties, x, z, openX, openZ, whole)
    ) }
    /** The open weak points off its body and over its sand (`openSeen`), so an upright phone gets both claws or the whole tail where there is room (#3208). */
    const openParts = GIANT_SCORPION.weakPoints.map(() => ({ x: 0, y: 0, z: 0 }))
    let openCount = 0
    const everyPartInFrame = (x: number, z: number): boolean => {
      const ground = groundFn(x, z)
      for (let i = 0; i < openCount; i++) {
        const p = openParts[i]
        _spot.set(x + p.x, ground + p.y, z + p.z)
        if (!pointInFrame(camera, _cam, groundFn, _spot.x, _spot.y, _spot.z, WEAK_POINT_NDC)) return false
        if (jettyHides(jetties, JETTY, _cam, _spot, 0)) return false
      }
      return true
    }
    const look = { heading: new THREE.Vector3(), headed: false }
    const perch: Perch = { x: 0, z: 0, slot: 0, sign: 1 }
    /** An upright phone has little room to step round the old town and the station: behind them will do there when no other spot does. */
    let behindTown = false
    /** The way it has turned across the look (`roomAcross`), 0 until it has. */
    let across: 1 | -1 | 0 = 0
    const stand: Stand = { ahead: 0, side: 0, on: false, backS: 0 }
    const viewed: RiderView = { x: 0, z: 0, lookX: 0, lookZ: -1 }
    let perched = false
    let placed = false
    let called = false
    let venom = 0
    let litFor = 0
    /** Its age when it last burst out of the sand, and how long no weak point has been in the rider's frame. */
    let riseFrom = 0
    let unseen = 0
    /** Its first burst is still waiting for the view to come up (`firstRiseHeld`). */
    let holding = true
    let faceTo = 0
    let gait = 0
    let lastX = 0
    let lastZ = 0
    /** `strikeClock` (#1749) and how long it has held this windup. */
    let strike = 0
    let strikeHeld = 0
    let turn = 0
    /** `openSeen`. */
    let openX = 0
    let openZ = 0
    let lookYaw = 0
    let tellT = 0
    let nextPuff = 0
    let moundUp = 0
    let defeatBurst = false
    /** Its age when it burrowed for the sinkhole and when that began to open (-1: not yet), whether it stands in the throat, and where. */
    let burrowFrom = -1
    let diveFrom = -1
    let inFunnel = false
    /** Which of `HOLES` (#2335). */
    let holeAt: 0 | 1 = 0
    /** Out of the first hole for the second, deep under and shut. */
    let between = false
    /** What a shot takes off its stinger in the sinkhole (`holeHarm`). */
    let harm = 1
    /** How open the funnel was last laid (-1: never), so it is uploaded only while it moves. */
    let funnelOpen = -1
    const throat = { x: 0, z: 0 }
    let nextPour = 0
    const tail = createTailPose()
    const step: FootStep = { dz: 0, lift: 0 }
    const footGround = new Float32Array(2 * B.feet.length)
    const liveTail = [0, 0, 0, 0]

    /** Puts `part` at joint `j` of `tail`, its middle `out` along the segment there. */
    const seatOnTail = (part: THREE.Object3D, j: number, out: number) => {
      const th = tail.theta[j]
      part.position.set(0, tail.y[j] + Math.cos(th) * out, tail.z[j] + Math.sin(th) * out)
      part.rotation.set(th, 0, 0)
    }

    /**
     * Whether the rider can shoot it (#937): a live, open weak point in the frame, no dune between; one shut between strikes doesn't
     * count. `openX`, `openZ` get the middle of the open ones off its body (`lastX`, `lastZ`);
     * on an upright phone, of its tail while a windup waits for that to come into the view (`strikeHeld`).
     */
    const openSeen = (frame: BossFrame): boolean => {
      const { state, night } = frame
      // By index, not `for…of parts`: that allocates an iterator and an entry array per weak point every frame (hard rule 8).
      const wps = state.spec.weakPoints
      const phase = currentPhase(state)
      const ground = groundFn(lastX, lastZ)
      let seen = false
      let n = 0
      let dx = 0
      let dz = 0
      const next = strikeHeld > 0 && isNarrow(camera) ? strike + STRIKE_WINDOW.rampS : strike
      for (let i = 0; i < wps.length; i++) {
        if (state.hp[i] <= 0 || wps[i].phase !== phase || !partAt(frame, i)) continue
        if (!scorpionPartShut(wps, state.hp, i, next, night)) {
          const part = openParts[n++]
          part.x = _wp.x - lastX
          part.y = Math.max(OPEN_UP, _wp.y - ground)
          part.z = _wp.z - lastZ
          dx += part.x
          dz += part.z
        }
        if (scorpionPartShut(wps, state.hp, i, strike, night)) continue
        // The top of its hit sphere: a stinger half in the sand is still a target, not a reason to burrow again.
        seen ||= pointInFrame(camera, _cam, groundFn, _wp.x, _wp.y + wps[i].radius, _wp.z, WEAK_POINT_NDC)
      }
      openCount = n
      if (n > 0) {
        openX = dx / n
        openZ = dz / n
      }
      return seen
    }

    /** Keeps it on the rider's look, or on a clear perch ahead where no spot on the look will do. True when it should burrow
     * and burst out again at a new spot (#937: a view can turn faster than it can scuttle after it). */
    const aim = (dt: number, frame: BossFrame | null): boolean => {
      aimAtRider(camera, _cam, look, input, dt)
      seenInput.forwardX = riderLook.x
      seenInput.forwardZ = riderLook.z
      unseen = !frame || !placed || openSeen(frame) ? 0 : unseen + dt
      const risen = frame !== null && frame.age - riseFrom > SCORPION_RISE.riseS
      const burrow = risen && unseen > BURROW_AFTER_S
      if (burrow) stand.on = false
      const narrow = isNarrow(camera)
      const standView = burrowFrom >= 0 ? (narrow ? STAND.plough : STAND.ploughWide) : narrow ? STAND.narrow : STAND.wide
      behindTown = false
      let onLook = standOnLook(stand, perch, seenInput, openX, openZ, standView, dt)
      if (!onLook && narrow) {
        behindTown = true
        onLook = standOnLook(stand, perch, seenInput, openX, openZ, standView, dt)
      }
      // Turned (#3032): facing as it did, the rails of the straight home left its last claw off the side of the picture to the run's end.
      if (!onLook && narrow && risen && !burrow && burrowFrom < 0) {
        across ||= roomAcross(stand, seenInput, openX, openZ, standView)
        if (across) {
          pivotOnLook(stand, perch, seenInput, openX, openZ)
          onLook = true
        }
      }
      if (!onLook) stand.on = false
      if (onLook || pickPerch(perch, input)) perched = true
      else if (!perched) firstSlot(perch, input)
      return burrow && onLook
    }

    // The tell: the dune heaves where it will burst out (`GIANT_SCORPION.tell.event` boosts the desert dust).
    const tell = (dt: number) => {
      const mound = moundRef.current
      if (!mound) return
      tellT += dt
      aim(dt, null)
      const ground = groundFn(perch.x, perch.z)
      moundUp = MOUND_HEIGHT * Math.min(1, tellT / 2) * (1 + 0.12 * Math.sin(tellT * 11))
      mound.position.set(perch.x, ground - 20, perch.z)
      if (tellT >= nextPuff) {
        nextPuff += PUFF_EVERY_S
        sandBurst(perch.x, ground + moundUp * 0.6, perch.z)
      }
      layMound(mound, moundUp)
    }

    const move = (frame: BossFrame) => {
      const { root, parts, state, retract, dt, age, sinceDefeat, night } = frame
      const limbs = limbsRef.current
      const mound = moundRef.current
      const funnelMesh = funnelRef.current
      const sky = venomRef.current
      if (!limbs || !mound || !funnelMesh || !sky) return
      // The mound settles once it has burst out.
      if (moundUp > 0) {
        moundUp = Math.max(0, moundUp - dt * MOUND_SETTLE)
        layMound(mound, moundUp, burrowFrom < 0 ? MOUND_RADIUS : PLOUGH.radius)
      }
      const fighting = sinceDefeat < 0
      if (holding && (holding = fighting && firstRiseHeld(age, lookSlope(camera.getWorldDirection(_p))))) riseFrom = age
      // The dive (#1365): the claws and the tail broken, it burrows where it stands and its furrow makes for the final lift;
      // there the sinkhole opens and it bursts out of the throat. Its stinger always has hits left for it (`ploughSpare`), so the sinkhole is the end of every fight (#2322).
      const view = isNarrow(camera) ? 1 : 0
      const ridden = rideProgress()
      if (fighting && burrowFrom < 0 && currentPhase(state) > 0) {
        burrowFrom = age
        throat.x = lastX
        throat.z = lastZ
        stand.on = false
        holeAt = firstHole(ridden, view)
        harm = holeHarm(holeAt, ridden, view)
      }
      const waiting = fighting && burrowFrom >= 0
      // Its second chance (#2335): the ride past the first hole, it burrows again there (so after `diveFrom`), the hole closing, for the second.
      if (waiting && inFunnel && !holeAt && ridden >= HOLES[1].fromT[view]) {
        if (burrowFrom <= diveFrom) burrowFrom = age
        if (age >= burrowFrom + SINKHOLE.diveS) {
          holeAt = 1
          harm = holeHarm(holeAt, ridden, view)
          between = true
          inFunnel = false
          diveFrom = funnelOpen = -1
        }
      }
      const hole = HOLES[holeAt]
      if (waiting && diveFrom < 0 && ridden >= hole.fromT[view]) diveFrom = age
      const sinceDive = diveFrom < 0 ? -1 : age - diveFrom
      if (!inFunnel && sinceDive >= SINKHOLE.diveS) {
        inFunnel = true
        placed = false
        riseFrom = age
      }
      const burrowed = burrowFrom >= 0 && (!inFunnel || burrowFrom > diveFrom)
      const sunk = burrowed ? smooth((age - burrowFrom) / SINKHOLE.diveS) : 0
      const falling = inFunnel && !fighting
      const breach = inFunnel && holeAt > 0 ? breachLift(age - riseFrom) : 0
      const aloft = falling || breach > 0
      const open = sinkholeOpen(sinceDive) * (inFunnel ? 1 - sunk : 1)
      const showFunnel = sinceDive >= 0
      if (showFunnel) {
        if (funnelOpen < 0) seatFunnel(funnelMesh, funnel, groundFn, hole)
        funnelMesh.visible = true
        if (open !== funnelOpen) layFunnel(funnel, open)
        funnelOpen = open
        SINKHOLE_HOLE.value.set(hole.x, hole.z, SINKHOLE.radius + SINKHOLE.lip / 2)
      }
      // To the sinkhole it ploughs on ahead of the rider, tail towards them, then makes for the hole as that opens (#2354).
      const ploughing = burrowed && !inFunnel
      if (waiting && age >= nextPour) {
        nextPour = age + POUR_EVERY_S
        const r = ploughing ? PLOUGH.radius : SINKHOLE.radius * 0.85
        const px = (ploughing ? lastX : hole.x) + Math.cos(age * 2.3) * r
        const pz = (ploughing ? lastZ : hole.z) + Math.sin(age * 2.3) * r
        sandBurst(px, groundFn(px, pz), pz)
      }
      if (inFunnel) {
        // Through its fall too, or the turn leaves it at the frame's edge; an upright phone's is too narrow for the eased heading, which trails the turn home by up to 38° (#3032).
        aimAtRider(camera, _cam, look, input, dt)
        sinkholePerch(perch, hole, _cam, falling || view > 0 ? riderLook : look.heading, falling ? FALL.slide : SINKHOLE.slide)
      } else if (ploughing && showFunnel) {
        perch.x = hole.x
        perch.z = hole.z
      } else if (fighting && aim(dt, frame)) {
        placed = false
        riseFrom = age
        unseen = 0
      }
      const p = perch
      // Under the sand its tail (`throat`) follows the perch and the body hangs off that; on the sand the body does.
      const follow = burrowFrom >= 0 ? throat : root.position
      carryWithLook(follow, viewed, _cam.x, _cam.z, riderLook.x, riderLook.z, view > 0 && stand.on && fighting && !ploughing)
      if (!placed) {
        follow.x = p.x
        follow.z = p.z
        lastX = p.x
        lastZ = p.z
      } else if (fighting || falling) {
        const tau = stand.on ? STAND.followTau : FOLLOW_TAU
        const k = 1 - Math.exp(-dt / tau)
        follow.x += (p.x - follow.x) * k
        follow.z += (p.z - follow.z) * k
      }
      const x = follow.x
      const z = follow.z
      const toRider = Math.atan2(_cam.x - x, _cam.z - z)
      const target = ploughing ? toRider + Math.PI : across ? Math.atan2(riderLook.x, riderLook.z) - across * ACROSS_YAW : faceYaw(toRider, Math.atan2(look.heading.x, look.heading.z), FACE_BLEND)
      faceTo = placed ? approachAngle(faceTo, target, 1 - Math.exp(-dt / TURN_TAU)) : target
      root.rotation.order = 'YXZ'
      root.rotation.y = faceTo
      root.rotation.x = inFunnel ? fallPitch(sinceDefeat) : 0
      const cy = Math.cos(faceTo)
      const sy = Math.sin(faceTo)
      if (fighting) gait = advanceGait(gait, Math.hypot(x - lastX, z - lastZ), dt)
      lastX = x
      lastZ = z

      let centre = groundFn(x, z)
      let ground = centre
      let back = B.tailBase[1] * sunk
      if (inFunnel) {
        // The stub stands `STUB_RISE` over the throat's sand; the body and legs are buried under the near wall.
        centre += sinkholeHeight(Math.hypot(x - hole.x, z - hole.z), open)
        ground = centre + STUB_RISE - FUNNEL_TAIL[0]
        // Beaten, it is thrown up whole into the back of the throat, then dragged under.
        back = FUNNEL_TAIL[1] + (FALL.back - FUNNEL_TAIL[1]) * smooth(sinceDefeat / FALL.heaveS)
      } else {
        ground = standGround(footGround, step, gait, groundFn, x, z, sy, cy, centre)
        ground += (centre - ground) * sunk
        if (ploughing) {
          moundUp = PLOUGH.height * sunk
          mound.position.set(x, centre - 20, z)
          layMound(mound, moundUp, PLOUGH.radius)
        }
      }
      PLOUGHING.x = x
      PLOUGHING.z = z
      const lit = night && fighting && (burrowFrom < 0 || inFunnel || age < burrowFrom + VENOM.lingerS) ? tailGlow(state.spec.weakPoints, state.hp) : 0
      litFor = lit > 0 ? litFor + dt : 0
      const shown = lit * venomEbb(litFor)
      venom = shown + (venom - shown) * Math.exp(-dt / VENOM.tau)
      sky.visible = venom > 0.01
      if (sky.visible) {
        const beyond = VENOM.beyond / (Math.hypot(x - camera.position.x, z - camera.position.z) || 1)
        sky.position.set(x + (x - camera.position.x) * beyond, ground + VENOM.up, z + (z - camera.position.z) * beyond)
        sky.lookAt(camera.position)
        SCORPION_VENOM_MAT.color.setScalar(venom)
      }
      root.position.x = x - sy * back
      root.position.z = z - cy * back
      root.position.y = ground + breach + (falling ? fallLift(sinceDefeat) : riseOffset(age - riseFrom, sinceDefeat) - sinkDepth(sunk, sinceDive, inFunnel || between))
      if (!placed && !holding) {
        placed = true
        sandBurst(x, centre, z, RISE_TRAUMA)
        if (night && !called) {
          called = true
          eventBus.emit('wave:announce', SCORPION_NIGHT.label, 'line')
        }
      }
      limbs.visible = (!inFunnel && sunk < 1) || aloft
      limbs.scale.y = 1 - sunk

      const femurs = limbs.children[0] as THREE.InstancedMesh
      const tibias = limbs.children[1] as THREE.InstancedMesh
      let n = 0
      for (let s = 0; s < 2 && limbs.visible; s++) {
        const side = s === 0 ? 1 : -1
        for (let leg = 0; leg < B.hips.length; leg++) {
          const [hx, hy, hz] = B.hips[leg]
          const [fx, fz] = B.feet[leg]
          footStep(step, gait, leg, side)
          const lx = side * fx
          const lz = fz + step.dz
          const fy = aloft ? 60 + 80 * Math.sin(age * 13 + leg * 2 + s) : footGround[s * B.feet.length + leg] - ground + step.lift
          const kx = side * (hx + (fx - hx) * 0.55)
          const kz = hz + (lz - hz) * 0.55
          const ky = Math.max(hy, fy) + B.kneeRise
          setLimb(femurs, n, side * hx, hy, hz, kx, ky, kz, B.femurRadius)
          setLimb(tibias, n++, kx, ky, kz, lx, fy, lz, B.tibiaRadius)
        }
      }

      const yaw = Math.atan2(input.forwardX, input.forwardZ)
      turn = easeTurn(turn, lookYaw, yaw, dt)
      lookYaw = yaw
      const lastStrike = strike
      // Its strikes keep time from the burst, not from the arrival.
      if (fighting && !holding) {
        const aimed = !windupDue(lastStrike, dt) || tailAimed(camera, groundFn, frame)
        strike = strikeClock(lastStrike, dt, aimed && turn < STRIKE_HOLD.turn, strikeHeld)
        strikeHeld = strike === lastStrike ? strikeHeld + dt : 0
      }
      const lunge = fighting ? lungeAmount(strike) : 0
      const raised = Math.max(0, lunge)
      const wps = state.spec.weakPoints
      if (ploughing) frame.harm = PLOUGH_HARM
      else if (inFunnel) frame.harm = harm
      for (let i = 0; i < wps.length; i++) retract(wps[i].id, fighting && (holding || (burrowed && (sinceDive > SINKHOLE.shutS || between || state.hp[i] < ploughSpare(age - burrowFrom))) || scorpionPartShut(wps, state.hp, i, strike, night)))
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? 1 : -1
        const id = s === 0 ? 'claw-l' : 'claw-r'
        const yaw = side * B.clawYaw
        const cx = side * B.claw[0] + Math.sin(age * 1.1 + s) * 18
        const cyy = B.claw[1] + Math.sin(age * 1.7 + s) * 12 + raised * 40
        const cz = B.claw[2] + Math.sin(age * 1.3 + s * 2) * 25 - raised * 30
        const wx = cx - Math.sin(yaw) * B.wristBack
        const wz = cz - Math.cos(yaw) * B.wristBack
        const ex = side * B.elbow[0]
        const ey = B.elbow[1] + Math.sin(age * 1.7 + s) * 8
        const ez = B.elbow[2]
        setLimb(femurs, n++, side * B.shoulder[0], B.shoulder[1], B.shoulder[2], ex, ey, ez, B.armRadius)
        setLimb(femurs, n++, ex, ey, ez, wx, cyy, wz, B.armRadius * 0.85)
        const claw = parts.get(id)
        if (claw) {
          claw.position.set(cx, cyy, cz)
          claw.rotation.y = yaw
        }
        const finger = fingers.current.get(id)
        if (finger) finger.rotation.y = -(0.15 + 0.45 * (0.5 + 0.5 * Math.sin(age * 2.4 + s * 1.7))) * (1 - raised)
      }
      femurs.instanceMatrix.needsUpdate = tibias.instanceMatrix.needsUpdate = true
      // Their bounds change every frame; recomputed only when something asks (the e2e box).
      femurs.boundingBox = tibias.boundingBox = null

      let live = 0
      for (let i = 0; i < T.segments; i++) {
        if (parts.get(TAIL_IDS[i])?.visible) liveTail[live++] = i
      }
      layTail(tail, live, lunge, fighting ? Math.sin(age * 1.6) * T.sway : 0)
      for (let j = 0; j < live; j++) {
        const seg = parts.get(TAIL_IDS[liveTail[j]])
        if (!seg) continue
        seatOnTail(seg, j, T.segLen * 0.5)
      }
      const stinger = parts.get('stinger')
      const th = tail.theta[live]
      if (stinger) seatOnTail(stinger, live, 0)
      if (fighting && !burrowed && lungeImpactBetween(lastStrike, strike)) {
        const tz = tail.z[live] + Math.sin(th) * STINGER_REACH
        const tx = root.position.x + tz * sy
        const tzw = root.position.z + tz * cy
        sandBurst(tx, groundFn(tx, tzw), tzw, LUNGE_TRAUMA)
      }
      SCORPION_STINGER_EXPOSED_MAT.emissiveIntensity = 2 + 0.8 * Math.sin(age * 7)

      if (!fighting && !defeatBurst) {
        defeatBurst = true
        for (let k = 0; k < 3; k++) sandBurst(x + Math.cos(k * 2.1) * 220, centre, z + Math.sin(k * 2.1) * 220, DEFEAT_TRAUMA)
      }
    }

    return { move, tell }
  }, [track, groundFn, camera, funnel])

  const renderWeakPoint = useCallback(
    (w: WeakPointSpec, exposed: boolean, night?: 'open' | 'shut') => {
      if (w.id === 'stinger') {
        return <mesh geometry={SCORPION_STINGER_GEO} material={exposed ? SCORPION_STINGER_EXPOSED_MAT : SCORPION_STINGER_MAT} />
      }
      if (w.id.startsWith('claw')) {
        return (
          // Mirrored, so its fixed finger is on the outside too.
          <group scale-x={w.id === 'claw-r' ? -1 : 1}>
            <mesh geometry={SCORPION_CLAW_GEO} material={SCORPION_SHELL_MAT} />
            <mesh
              ref={(m) => {
                if (m) fingers.current.set(w.id, m)
              }}
              position={SCORPION_FINGER_HINGE}
              geometry={SCORPION_FINGER_GEO}
              material={SCORPION_SHELL_MAT}
            />
          </group>
        )
      }
      const s = T.radii[Number(w.id.slice('tail-'.length))] / T.radii[0]
      return <mesh geometry={SCORPION_TAIL_SEGMENT_GEO} material={night === 'open' ? SCORPION_STINGER_EXPOSED_MAT : SCORPION_TAIL_MAT} scale={[s, 1, s]} />
    },
    [],
  )

  const body = (
    <>
      <mesh geometry={SCORPION_BODY_GEO} material={SCORPION_SHELL_MAT} />
      <mesh geometry={SCORPION_GLOW_GEO} material={SCORPION_GLOW_MAT} />
      <group ref={limbsRef}>
        <instancedMesh args={[SCORPION_FEMUR_GEO, SCORPION_LIMB_MAT, 12]} frustumCulled={false} />
        <instancedMesh args={[SCORPION_TIBIA_GEO, SCORPION_LIMB_MAT, 8]} frustumCulled={false} />
      </group>
    </>
  )

  return (
    <BossBase
      {...props}
      spec={GIANT_SCORPION}
      move={move}
      tell={tell}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={FALL.goneS}
      defeatBurst={encore.burst}
      deathStyle={SCORPION_SHARD_DEATH_STYLE}
    >
      <mesh ref={moundRef} geometry={SCORPION_MOUND_GEO} material={SCORPION_MOUND_MAT} visible={false} />
      <mesh ref={funnelRef} geometry={funnel.geo} material={SCORPION_MOUND_MAT} visible={false} />
      <mesh ref={venomRef} geometry={SCORPION_VENOM_GEO} material={SCORPION_VENOM_MAT} scale={VENOM.radius} visible={false} />
    </BossBase>
  )
}
