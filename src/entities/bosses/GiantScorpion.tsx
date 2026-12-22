import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { BOSS_DEFEAT_DEATH_STYLE } from '@/effects/deathStyles'
import { SAND_BURST_DEATH_STYLE, SCORPION_SHARD_DEATH_STYLE } from '@/effects/worldDeathStyles/desert'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { desertObstacles, layoutDesert } from '@/levels/environments/biomes/desert/desertLayout'
import { SINKHOLE_HOLE } from '@/levels/environments/biomes/desert/sandRipples'
import { rideProgress } from '@/track/rideProgress.hot'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { setLimb } from './bossLimbs'
import { groundBurst } from './groundBurst'
import { currentPhase, isExposed, type WeakPointSpec } from './bossModel'
import { GIANT_SCORPION } from './bossSpecs'
import {
  SCORPION_BODY_GEO, SCORPION_CLAW_GEO, SCORPION_FEMUR_GEO, SCORPION_FINGER_GEO, SCORPION_FINGER_HINGE, SCORPION_GLOW_GEO, SCORPION_GLOW_MAT,
  SCORPION_LIMB_MAT, SCORPION_MOUND_GEO, SCORPION_MOUND_MAT, SCORPION_SHELL_MAT, SCORPION_STINGER_EXPOSED_MAT,
  SCORPION_STINGER_GEO, SCORPION_STINGER_MAT, SCORPION_TAIL_MAT, SCORPION_TAIL_SEGMENT_GEO, SCORPION_TIBIA_GEO,
} from './giantScorpionAssets'
import {
  SCORPION_BODY, SCORPION_RISE, advanceGait, approachAngle, createTailPose, faceYaw, firstSlot, footStep, layTail,
  lungeAmount, lungeImpactBetween, PERCH, scorpionPartShut, perchBehind, pickPerch, pickSeenPerch, riseOffset, firstRiseHeld, standGround, leadLook, easeTurn, strikeClock, STRIKE_HOLD, windupDue, holdPlant, NARROW, standNarrow, type StrikePlant, type FootStep, type Perch, type PerchInput,
} from './scorpionMotion.hot'
import { SCORPION_TAIL } from './bossBodies'
import { aimAtRider, lookSlope, pointInFrame, riderLook } from './bossAim.hot'
import { isNarrow } from '@/track/cameraFov.hot'
import { smooth } from './bossCycle.hot'
import { FALL, FUNNEL_PITCH, fallLift, fallPitch, HOLES, SINKHOLE, sinkholeHeight, sinkholeOpen, sinkholePerch } from './scorpionSinkhole'
import { useDispose } from '../../levels/environments/shared/useDispose'

const B = SCORPION_BODY
const T = SCORPION_TAIL
const TAIL_IDS = Array.from({ length: T.segments }, (_, i) => `tail-${i}`)
const FOLLOW_TAU = 1
/** Planted for a strike (`plantStrike`) it keeps up with the rider's look closely. */
const PLANT_FOLLOW_TAU = 0.12
const NARROW_FOLLOW_TAU = 0.25
const TURN_TAU = 0.6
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

/** A perch it can burst out on: its claws and its raised stinger both well inside the rider's frame as it looks now, no dune
 * between. Near slots put a tail ~480 tall over the top of the frame, and a lift's pitch puts the near sand under it (#937). */
const SEEN_NDC = 0.75
const CLAW_HEIGHT = 80
const STINGER_HEIGHT = 480
/** No weak point in the frame this long, it burrows and bursts out again in it. */
const BURROW_AFTER_S = 0.5
const WEAK_POINT_NDC = 0.9
function inFrame(camera: THREE.Camera, groundFn: HeightFunction, x: number, z: number, top: number): boolean {
  const ground = groundFn(x, z)
  return pointInFrame(camera, _cam, groundFn, x, ground + CLAW_HEIGHT, z, SEEN_NDC) && pointInFrame(camera, _cam, groundFn, x, ground + top, z, SEEN_NDC)
}

const _wp = new THREE.Vector3()

const partAt = ({ parts, state }: BossFrame, i: number) => parts.get(state.spec.weakPoints[i].id)?.getWorldPosition(_wp)

/**
 * Whether the rider can shoot it (#937): a live, open weak point in the frame, no dune between; one shut between strikes doesn't
 * count. `out.openX`, `openZ` get the middle of the open ones off its body (`lastX`, `lastZ`).
 */
function openSeen(out: { openX: number; openZ: number; strike: number; lastX: number; lastZ: number }, camera: THREE.Camera, groundFn: HeightFunction, frame: BossFrame): boolean {
  const { state } = frame
  // By index, not `for…of parts`: that allocates an iterator and an entry array per weak point every frame (hard rule 8).
  const wps = state.spec.weakPoints
  const phase = currentPhase(state)
  let seen = false
  let n = 0
  let dx = 0
  let dz = 0
  for (let i = 0; i < wps.length; i++) {
    if (state.hp[i] <= 0 || wps[i].phase !== phase || scorpionPartShut(wps, state.hp, i, out.strike)) continue
    if (!partAt(frame, i)) continue
    dx += _wp.x - out.lastX
    dz += _wp.z - out.lastZ
    n++
    // The top of its hit sphere: a stinger half in the sand is still a target, not a reason to burrow again.
    seen ||= pointInFrame(camera, _cam, groundFn, _wp.x, _wp.y + wps[i].radius, _wp.z, WEAK_POINT_NDC)
  }
  if (n > 0) {
    out.openX = dx / n
    out.openZ = dz / n
  }
  return seen
}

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
/** Seconds its furrow takes from where it burrowed to the sinkhole. */
const FURROW_S = 1.5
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
    c.copy(throat).lerp(rim, Math.min(1, radius[v] / SINKHOLE.radius) ** 0.7).toArray(colors, v * 3)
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

function layMound(mound: THREE.Mesh, height: number) {
  mound.visible = height > 0
  mound.scale.set(MOUND_RADIUS, Math.max(height, 1e-3), MOUND_RADIUS)
}

const sandBurst = (x: number, y: number, z: number, trauma?: readonly [number, number]) => groundBurst(SAND_BURST_DEATH_STYLE, x, y, z, trauma)

/** Desert finale: break both claws and the four tail segments, then the stinger in the sinkhole. */
export default function GiantScorpion(props: BossProps) {
  const { track, groundFn } = props
  const camera = useThree((s) => s.camera)
  const limbsRef = useRef<THREE.Group>(null)
  const moundRef = useRef<THREE.Mesh>(null)
  const funnelRef = useRef<THREE.Mesh>(null)
  const funnel = useMemo(buildFunnel, [])
  useDispose(funnel.geo)
  useEffect(() => () => void SINKHOLE_HOLE.value.set(0, 0, 0), [])

  const input = useMemo<PerchInput>(
    () => ({
      index: buildTrackIndex(track),
      avoid: desertObstacles(layoutDesert(groundFn, track).mesas),
      camera: { x: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
    }),
    [track, groundFn],
  )

  const sim = useMemo(
    () => ({
      heading: new THREE.Vector3(),
      headed: false,
      perch: { x: 0, z: 0, slot: 0, sign: 1 } as Perch,
      lead: { x: 0, z: -1, sign: 1 as 1 | -1 },
      /** Where it planted its feet for this strike, [ahead, side] on the rider's look (`on` false: not planted). */
      plant: { ahead: 0, side: 0, on: false } as StrikePlant,
      perched: false,
      placed: false,
      /** Its age when it last burst out of the sand, and how long no weak point has been in the rider's frame. */
      riseFrom: 0,
      unseen: 0,
      /** Its first burst is still waiting for the view to come up (`firstRiseHeld`). */
      holding: true,
      yaw: 0,
      gait: 0,
      lastX: 0,
      lastZ: 0,
      /** `strikeClock` (#1749) and how long it has held this windup. */
      strike: 0,
      strikeHeld: 0,
      tailCentral: true,
      reperched: false,
      turn: 0,
      /** `openSeen`. */
      openX: 0,
      openZ: 0,
      lookYaw: 0,
      tell: 0,
      nextPuff: 0,
      mound: 0,
      defeatBurst: false,
      /** Its age when it burrowed for the sinkhole and when that began to open (-1: not yet), whether it stands in the throat, and where. */
      burrowFrom: -1,
      diveFrom: -1,
      inFunnel: false,
      /** Which of `HOLES` (#2335). */
      hole: 0,
      /** How open the funnel was last laid (-1: never), so it is uploaded only while it moves. */
      funnelOpen: -1,
      throat: { x: 0, z: 0 },
      nextPour: 0,
      tail: createTailPose(),
      step: { dz: 0, lift: 0 } as FootStep,
      footGround: new Float32Array(2 * B.feet.length),
      liveTail: [0, 0, 0, 0],
      fingers: new Map<string, THREE.Mesh>(),
    }),
    [],
  )

  /** Only spots in the frame: for when its perch has left it, and for `standNarrow`. */
  const seenInput = useMemo<PerchInput>(
    () => ({
      ...input,
      seen: (x, z) => inFrame(camera, groundFn, x, z, isNarrow(camera) ? CLAW_HEIGHT : STINGER_HEIGHT),
    }),
    [input, camera, groundFn],
  )

  /** Keeps a clear perch ahead of the rider, or the one it has when every slot is blocked. True when it should burrow and
   * burst out at a new perch (#937: on level 2's final stretch the view turns faster than it can scuttle after it). */
  const aim = useCallback(
    (dt: number, frame: BossFrame | null): boolean => {
      aimAtRider(camera, _cam, sim, input, dt)
      const narrow = isNarrow(camera)
      seenInput.forwardX = riderLook.x
      seenInput.forwardZ = riderLook.z
      sim.unseen = !frame || !sim.placed || openSeen(sim, camera, groundFn, frame) ? 0 : sim.unseen + dt
      const risen = frame !== null && frame.age - sim.riseFrom > SCORPION_RISE.riseS
      const offAim = !sim.reperched && !sim.tailCentral && sim.strikeHeld > STRIKE_HOLD.reperchS
      const burrow = risen && (sim.unseen > BURROW_AFTER_S || offAim)
      if (burrow) {
        sim.reperched ||= offAim
        const lagX = sim.heading.x
        const lagZ = sim.heading.z
        sim.headed = false
        aimAtRider(camera, _cam, sim, input, 0)
        leadLook(sim.lead, lagX, lagZ, input.forwardX, input.forwardZ, sim.perch.sign)
        sim.perch.sign = sim.lead.sign
        if (narrow) sim.plant.on = false
        else {
          seenInput.forwardX = sim.lead.x
          seenInput.forwardZ = sim.lead.z
          if (pickSeenPerch(sim.perch, seenInput)) return true
        }
      }
      if (narrow && standNarrow(sim.plant, sim.perch, seenInput, sim.openX, sim.openZ, NARROW.far)) {
        sim.perched = true
        return burrow
      }
      if (holdPlant(sim.plant, sim.perch, input, frame ? sim.strike : -1, riderLook.x, riderLook.z, sim.lastX, sim.lastZ)) return false
      // A far slot (`SEEN_PERCH` only) is held: `pickPerch` doesn't know it and would pull the perch back under the frame.
      // Once the ride has passed it, it gives way to `pickPerch` rather than waiting on a seen slot that may not come.
      if (sim.perch.slot >= PERCH.slots.length && !perchBehind(sim.perch, input)) return false
      if (pickPerch(sim.perch, input)) sim.perched = true
      else if (!sim.perched) firstSlot(sim.perch, input)
      return false
    },
    [camera, sim, input, seenInput, groundFn],
  )

  // The tell: the dune heaves where it will burst out (`GIANT_SCORPION.tell.event` boosts the desert dust).
  const tell = useCallback(
    (dt: number) => {
      const mound = moundRef.current
      if (!mound) return
      sim.tell += dt
      aim(dt, null)
      const ground = groundFn(sim.perch.x, sim.perch.z)
      sim.mound = MOUND_HEIGHT * Math.min(1, sim.tell / 2) * (1 + 0.12 * Math.sin(sim.tell * 11))
      mound.position.set(sim.perch.x, ground - 20, sim.perch.z)
      if (sim.tell >= sim.nextPuff) {
        sim.nextPuff += PUFF_EVERY_S
        sandBurst(sim.perch.x, ground + sim.mound * 0.6, sim.perch.z)
      }
      layMound(mound, sim.mound)
    },
    [sim, aim, groundFn],
  )

  const move = useCallback(
    (frame: BossFrame) => {
      const { root, parts, state, retract, dt, age, sinceDefeat } = frame
      const limbs = limbsRef.current
      if (!limbs) return
      // The mound settles once it has burst out.
      if (sim.mound > 0 && moundRef.current) {
        sim.mound = Math.max(0, sim.mound - dt * MOUND_SETTLE)
        layMound(moundRef.current, sim.mound)
      }
      const fighting = sinceDefeat < 0
      if (sim.holding && (sim.holding = fighting && firstRiseHeld(age, lookSlope(camera.getWorldDirection(_p))))) sim.riseFrom = age
      // The dive (#1365): the claws and the tail broken, it burrows where it stands and its furrow makes for the final lift;
      // there the sinkhole opens and it bursts out of the throat. Its stinger is only ever shot in it, so the sinkhole is the end of every fight (#2322).
      if (fighting && sim.burrowFrom < 0 && currentPhase(state) > 0) sim.burrowFrom = age
      const view = isNarrow(camera) ? 1 : 0
      const ridden = rideProgress()
      const waiting = fighting && sim.burrowFrom >= 0
      // Its second chance (#2335): the ride past the first hole, it burrows again there (so after `diveFrom`), the hole closing, for the second.
      if (waiting && !sim.hole && ridden >= HOLES[1].fromT[view]) {
        if (sim.inFunnel && sim.burrowFrom <= sim.diveFrom) sim.burrowFrom = age
        if (!sim.inFunnel || age >= sim.burrowFrom + SINKHOLE.diveS) {
          sim.hole = 1
          sim.inFunnel = false
          sim.diveFrom = sim.funnelOpen = -1
        }
      }
      const hole = HOLES[sim.hole]
      if (waiting && sim.diveFrom < 0 && ridden >= hole.fromT[view]) sim.diveFrom = age
      const sinceDive = sim.diveFrom < 0 ? -1 : age - sim.diveFrom
      if (!sim.inFunnel && sinceDive >= SINKHOLE.diveS) {
        sim.inFunnel = true
        sim.placed = false
        sim.riseFrom = age
      }
      const burrowed = sim.burrowFrom >= 0 && (!sim.inFunnel || sim.burrowFrom > sim.diveFrom)
      const sunk = burrowed ? smooth((age - sim.burrowFrom) / SINKHOLE.diveS) : 0
      const falling = sim.inFunnel && !fighting
      const open = sinkholeOpen(sinceDive) * (sim.inFunnel ? 1 - sunk : 1)
      const funnelMesh = funnelRef.current
      const showFunnel = sinceDive >= 0
      if (funnelMesh && showFunnel) {
        if (sim.funnelOpen < 0) seatFunnel(funnelMesh, funnel, groundFn, hole)
        funnelMesh.visible = true
        if (open !== sim.funnelOpen) layFunnel(funnel, open)
        sim.funnelOpen = open
        SINKHOLE_HOLE.value.set(hole.x, hole.z, SINKHOLE.radius + SINKHOLE.lip / 2)
      }
      // Sand pours over the open rim; before that its furrow runs from where it burrowed to where the sinkhole will open.
      if ((burrowed || showFunnel) && age >= sim.nextPour) {
        sim.nextPour = age + POUR_EVERY_S
        const r = SINKHOLE.radius * 0.85
        const k = showFunnel ? 1 : smooth((age - sim.burrowFrom) / FURROW_S)
        const px = sim.lastX + (hole.x + Math.cos(age * 2.3) * r - sim.lastX) * k
        const pz = sim.lastZ + (hole.z + Math.sin(age * 2.3) * r - sim.lastZ) * k
        sandBurst(px, groundFn(px, pz), pz)
      }
      if (sim.inFunnel) {
        // Through its fall too, or the turn leaves it at the frame's edge.
        aimAtRider(camera, _cam, sim, input, dt)
        sinkholePerch(sim.perch, hole, _cam, falling ? riderLook : sim.heading, falling ? FALL.slide : SINKHOLE.slide)
      } else if (fighting && !burrowed && aim(dt, frame)) {
        sim.placed = false
        sim.riseFrom = age
        sim.unseen = 0
      }
      const p = sim.perch
      // In the sinkhole the throat point follows the perch and the body hangs off it; on the sand the body does.
      const follow = sim.inFunnel ? sim.throat : root.position
      if (!sim.placed) {
        follow.x = p.x
        follow.z = p.z
        sim.lastX = p.x
        sim.lastZ = p.z
      } else if (fighting || falling) {
        const tau = isNarrow(camera) ? NARROW_FOLLOW_TAU : sim.plant.on ? PLANT_FOLLOW_TAU : FOLLOW_TAU
        const k = 1 - Math.exp(-dt / tau)
        follow.x += (p.x - follow.x) * k
        follow.z += (p.z - follow.z) * k
      }
      const x = follow.x
      const z = follow.z
      const target = faceYaw(Math.atan2(_cam.x - x, _cam.z - z), Math.atan2(sim.heading.x, sim.heading.z), FACE_BLEND)
      sim.yaw = sim.placed ? approachAngle(sim.yaw, target, 1 - Math.exp(-dt / TURN_TAU)) : target
      root.rotation.order = 'YXZ'
      root.rotation.y = sim.yaw
      root.rotation.x = sim.inFunnel ? fallPitch(sinceDefeat) : 0
      const cy = Math.cos(sim.yaw)
      const sy = Math.sin(sim.yaw)
      if (fighting) sim.gait = advanceGait(sim.gait, Math.hypot(x - sim.lastX, z - sim.lastZ), dt)
      sim.lastX = x
      sim.lastZ = z

      let centre = groundFn(x, z)
      let ground = centre
      if (sim.inFunnel) {
        // The stub stands `STUB_RISE` over the throat's sand; the body and legs are buried under the near wall.
        centre += sinkholeHeight(Math.hypot(x - hole.x, z - hole.z), open)
        ground = centre + STUB_RISE - FUNNEL_TAIL[0]
        // Beaten, it is thrown up whole into the back of the throat, then dragged under.
        const back = FUNNEL_TAIL[1] + (FALL.back - FUNNEL_TAIL[1]) * smooth(sinceDefeat / FALL.heaveS)
        root.position.x = x - sy * back
        root.position.z = z - cy * back
      } else {
        ground = standGround(sim.footGround, sim.step, sim.gait, groundFn, x, z, sy, cy, centre)
      }
      root.position.y = ground + (falling ? fallLift(sinceDefeat) : riseOffset(age - sim.riseFrom, sinceDefeat) - SCORPION_RISE.depth * sunk)
      if (!sim.placed && !sim.holding) {
        sim.placed = true
        sandBurst(x, centre, z, RISE_TRAUMA)
      }
      limbs.visible = !sim.inFunnel || falling

      const femurs = limbs.children[0] as THREE.InstancedMesh
      const tibias = limbs.children[1] as THREE.InstancedMesh
      let n = 0
      for (let s = 0; s < 2 && limbs.visible; s++) {
        const side = s === 0 ? 1 : -1
        for (let leg = 0; leg < B.hips.length; leg++) {
          const [hx, hy, hz] = B.hips[leg]
          const [fx, fz] = B.feet[leg]
          footStep(sim.step, sim.gait, leg, side)
          const lx = side * fx
          const lz = fz + sim.step.dz
          const fy = falling ? 60 + 80 * Math.sin(age * 13 + leg * 2 + s) : sim.footGround[s * B.feet.length + leg] - ground + sim.step.lift
          const kx = side * (hx + (fx - hx) * 0.55)
          const kz = hz + (lz - hz) * 0.55
          const ky = Math.max(hy, fy) + B.kneeRise
          setLimb(femurs, n, side * hx, hy, hz, kx, ky, kz, B.femurRadius)
          setLimb(tibias, n++, kx, ky, kz, lx, fy, lz, B.tibiaRadius)
        }
      }

      const yaw = Math.atan2(input.forwardX, input.forwardZ)
      sim.turn = easeTurn(sim.turn, sim.lookYaw, yaw, dt)
      sim.lookYaw = yaw
      const lastStrike = sim.strike
      // Its strikes keep time from the burst, not from the arrival.
      if (fighting && !sim.holding) {
        sim.tailCentral = !windupDue(lastStrike, dt) || tailAimed(camera, groundFn, frame)
        sim.strike = strikeClock(lastStrike, dt, sim.tailCentral && sim.turn < STRIKE_HOLD.turn, sim.strikeHeld)
        sim.strikeHeld = sim.strike === lastStrike ? sim.strikeHeld + dt : 0
        if (sim.strikeHeld === 0) sim.reperched = false
      }
      const strike = sim.strike
      const lunge = fighting ? lungeAmount(strike) : 0
      const raised = Math.max(0, lunge)
      const wps = state.spec.weakPoints
      for (let i = 0; i < wps.length; i++) retract(wps[i].id, fighting && (sim.holding || burrowed || scorpionPartShut(wps, state.hp, i, strike)))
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
        const finger = sim.fingers.get(id)
        if (finger) finger.rotation.y = -(0.15 + 0.45 * (0.5 + 0.5 * Math.sin(age * 2.4 + s * 1.7))) * (1 - raised)
      }
      femurs.instanceMatrix.needsUpdate = tibias.instanceMatrix.needsUpdate = true
      // Their bounds change every frame; recomputed only when something asks (the e2e box).
      femurs.boundingBox = tibias.boundingBox = null

      let live = 0
      for (let i = 0; i < T.segments; i++) {
        if (parts.get(TAIL_IDS[i])?.visible) sim.liveTail[live++] = i
      }
      const pose = layTail(sim.tail, live, lunge, fighting ? Math.sin(age * 1.6) * T.sway : 0)
      for (let j = 0; j < live; j++) {
        const seg = parts.get(TAIL_IDS[sim.liveTail[j]])
        if (!seg) continue
        const th = pose.theta[j]
        seg.position.set(0, pose.y[j] + Math.cos(th) * T.segLen * 0.5, pose.z[j] + Math.sin(th) * T.segLen * 0.5)
        seg.rotation.set(th, 0, 0)
      }
      const stinger = parts.get('stinger')
      const th = pose.theta[live]
      if (stinger) {
        stinger.position.set(0, pose.y[live], pose.z[live])
        stinger.rotation.set(th, 0, 0)
      }
      if (fighting && !burrowed && lungeImpactBetween(lastStrike, strike)) {
        const tz = pose.z[live] + Math.sin(th) * STINGER_REACH
        const tx = root.position.x + tz * sy
        const tzw = root.position.z + tz * cy
        sandBurst(tx, groundFn(tx, tzw), tzw, LUNGE_TRAUMA)
      }
      if (isExposed(state, 'stinger')) SCORPION_STINGER_EXPOSED_MAT.emissiveIntensity = 2 + 0.8 * Math.sin(age * 7)

      if (!fighting && !sim.defeatBurst) {
        sim.defeatBurst = true
        for (let k = 0; k < 3; k++) {
          sandBurst(x + Math.cos(k * 2.1) * 220, centre, z + Math.sin(k * 2.1) * 220, DEFEAT_TRAUMA)
        }
      }
    },
    [aim, groundFn, sim, camera, input, funnel],
  )

  const renderWeakPoint = useCallback(
    (w: WeakPointSpec, exposed: boolean) => {
      if (w.id === 'stinger') {
        return <mesh geometry={SCORPION_STINGER_GEO} material={exposed ? SCORPION_STINGER_EXPOSED_MAT : SCORPION_STINGER_MAT} />
      }
      if (w.id.startsWith('claw')) {
        return (
          // Mirrored, so its fixed finger is on the outside too.
          <group scale={w.id === 'claw-r' ? [-1, 1, 1] : [1, 1, 1]}>
            <mesh geometry={SCORPION_CLAW_GEO} material={SCORPION_SHELL_MAT} />
            <mesh
              ref={(m) => {
                if (m) sim.fingers.set(w.id, m)
                else sim.fingers.delete(w.id)
              }}
              position={SCORPION_FINGER_HINGE}
              geometry={SCORPION_FINGER_GEO}
              material={SCORPION_SHELL_MAT}
            />
          </group>
        )
      }
      const s = T.radii[Number(w.id.slice('tail-'.length))] / T.radii[0]
      return <mesh geometry={SCORPION_TAIL_SEGMENT_GEO} material={SCORPION_TAIL_MAT} scale={[s, 1, s]} />
    },
    [sim],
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
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
      deathStyle={SCORPION_SHARD_DEATH_STYLE}
    >
      <mesh ref={moundRef} geometry={SCORPION_MOUND_GEO} material={SCORPION_MOUND_MAT} visible={false} />
      <mesh ref={funnelRef} geometry={funnel.geo} material={SCORPION_MOUND_MAT} visible={false} />
    </BossBase>
  )
}
