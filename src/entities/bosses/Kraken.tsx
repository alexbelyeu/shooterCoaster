import { useCallback, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { KRAKEN_SPLASH_DEATH_STYLE } from '@/effects/deathStyles'
import { WHALE_RAM_DEATH_STYLE } from '@/effects/worldDeathStyles/ocean'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import { createFoamMaterial, createFoamRingGeometry } from '@/levels/environments/biomes/ocean/seaMaterials'
import { oceanLayout, seaObstacles } from '@/levels/environments/biomes/ocean/seaPlacement'
import { MAELSTROM_NOW } from '@/levels/environments/biomes/ocean/maelstromNow'
import { createWhaleGeometry } from '@/levels/environments/biomes/ocean/seaProps'
import { e2eWhale, isE2E, sceneSeconds } from '@/testing/e2eState'
import { createRng, hashString } from '@/utils/rng'
import { SEA_SPRAY_EVENT } from '@/ui/hud/SnowSplat'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import type { WeakPointSpec } from './bossModel'
import { KRAKEN } from './bossSpecs'
import {
  KRAKEN_ARMS_GEO, KRAKEN_EYE_FACE_GEO, KRAKEN_EYE_GEO, KRAKEN_EYE_MAT, KRAKEN_HEAD_GEO, KRAKEN_PAD_GEO, KRAKEN_PAD_MAT,
  KRAKEN_SEGMENT_GEO, KRAKEN_SKIN_KEY, KRAKEN_SKIN_MAT,
} from './krakenAssets'
import {
  createChain, dragSpan, GRIP, PAD_LOW, RAM, SURFACE, UNDER, type Chain, type HeadFrame, type RamFrame, type Spot, type TentacleFrame,
} from './krakenMotion'
import { KRAKEN_HEAD, KRAKEN_TENTACLE } from './bossBodies'
import {
  armsLetGo, behind, dragAlong, eyeShutUnder, fallAlong, goesUnder, gripFrame, headFrame, headUnder, layChain, padDrop, padShut, pickSpot, ramFrame, ramHitBetween,
  segmentRadius, sideShare, slamImpactBetween, spotAt, surfacing, tentacleFrame, tippedEye, turnToward, UNDER_EYE,
} from './krakenMotion.hot'
import { isNarrow } from '@/track/cameraFov.hot'
import { smooth } from './bossCycle.hot'
import { useDispose } from '../../levels/environments/shared/useDispose'

const T = KRAKEN_TENTACLE
const H = KRAKEN_HEAD
/** The pads' tentacles, then the two that grip the rails (#1376). */
const ARMS = T.count + 2
const SEGMENT_COUNT = ARMS * T.segments
const HEAD_FOAM = T.count
const EYE_INDEX = KRAKEN.weakPoints.findIndex((w) => w.id === 'eye')
/** Segments wholly this far under the surface are not drawn. */
const HIDDEN_BELOW = -20
/** A weak point not out of the water parks here, where nothing can aim at it. */
const PARKED_Y = -9999
/** Past this distance a surfaced tentacle or head has been left behind and goes down. */
const LEFT_BEHIND = 2200
const RISE_TRAUMA = [0.15, 300] as const
const SLAM_TRAUMA = [0.4, 450] as const
const DEFEAT_TRAUMA = [0.8, 900] as const
const RAM_TRAUMA = [0.55, 600] as const
const EXIT_SECONDS = H.defeatSinkS + 0.8

type Mode = 'waiting' | 'up' | 'gone'

interface Run {
  mode: Mode
  tau: number
  sinkAt: number
  sinkS: number
  wait: number
  spot: Spot
  /** Arm lengths it stands lowered so its pad stays in the aim (#2031). */
  drop: number
}

const newRun = (wait: number, sinkS: number): Run => ({
  mode: 'waiting', tau: 0, sinkAt: Infinity, sinkS, wait, spot: { x: 0, z: 0, outX: 1, outZ: 0 }, drop: 0,
})

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const _m = new THREE.Matrix4()
const _cam = new THREE.Vector3()
const _fwd = new THREE.Vector3()
const _p = new THREE.Vector3()
const _camXZ = { x: 0, y: 0, z: 0 }
const _under = { x: 0, y: 0, z: 0 }
const _eyeOff = { y: 0, out: 0 }
const _ramFrom = new THREE.Vector3()
const _ramTo = new THREE.Vector3()
/** The eye squashed this flat while it is shut under the sea. */
const EYE_SHUT_SCALE = 0.15
/** The head this far out of the sea shows its eye; lower, the eye is parked out of sight. */
const EYE_OUT_EMERGE = 0.3
/** The skin's camera light while the head is over the rider under the sea, fading as it surfaces (#2123). */
const UNDER_KEY = 0.9
/** Its arms (`KRAKEN_ARMS_GEO`) spread from this far out under the head toward the rider, this far under the sea. */
const SPRAWL = { out: 120, y: -35 } as const

/**
 * Lays tentacle `i`'s segments root-local, rising at (px, pz) and leaning along (dx, dz), and sets its pad on the
 * pad segment's rider-facing side. Returns its radius at the waterline (0 when no segment crosses it).
 */
export function layTentacle(
  segments: THREE.InstancedMesh, i: number, chain: Chain, dx: number, dz: number, px: number, pz: number, pad: THREE.Object3D | undefined,
): number {
  const base = i * T.segments
  let foamR = 0
  for (let k = 0; k < T.segments; k++) {
    const y0 = chain.y[k]
    const y1 = chain.y[k + 1]
    if (y0 <= 0 && y1 > 0) foamR = segmentRadius(k + -y0 / (y1 - y0))
    if (Math.max(y0, y1) < HIDDEN_BELOW) {
      segments.setMatrixAt(base + k, ZERO)
      continue
    }
    const c = Math.cos(chain.theta[k])
    const s = Math.sin(chain.theta[k])
    const r = segmentRadius(k)
    const len = T.segLen * 1.06
    // Columns: x' = cosθ·d − sinθ·up (the pale side is −x'), y' = along the segment, z' = d × up.
    _m.set(
      c * dx * r, s * dx * len, -dz * r, px + dx * chain.u[k],
      -s * r, c * len, 0, y0,
      c * dz * r, s * dz * len, dx * r, pz + dz * chain.u[k],
      0, 0, 0, 1,
    )
    segments.setMatrixAt(base + k, _m)
  }
  if (pad) {
    const k = T.padSegment
    const c = Math.cos(chain.theta[k])
    const s = Math.sin(chain.theta[k])
    const along = T.segLen * 0.55
    const inset = segmentRadius(k + 0.55) * 0.92
    pad.position.set(
      px + dx * chain.u[k] + s * dx * along - c * dx * inset,
      chain.y[k] + c * along + s * inset,
      pz + dz * chain.u[k] + s * dz * along - c * dz * inset,
    )
    _m.set(c * dx, s * dx, -dz, 0, -s, c, 0, 0, c * dz, s * dz, dx, 0, 0, 0, 0, 1)
    pad.quaternion.setFromRotationMatrix(_m)
  }
  return foamR
}

function renderWeakPoint(w: WeakPointSpec) {
  return w.id === 'eye'
    ? (
      <>
        <mesh geometry={KRAKEN_EYE_GEO} material={KRAKEN_EYE_MAT} />
        <mesh geometry={KRAKEN_EYE_FACE_GEO} material={KRAKEN_SKIN_MAT} />
      </>
    )
    : <mesh geometry={KRAKEN_PAD_GEO} material={KRAKEN_PAD_MAT} />
}

function splash(x: number, z: number, trauma: readonly [number, number], sound: boolean) {
  _p.set(x, 0, z)
  getExplosionPool()?.explode(_p, KRAKEN_SPLASH_DEATH_STYLE)
  eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
  if (sound) sfx().kill(1, 'splash', placeSound(_p))
}

/**
 * Ocean finale: shoot the sucker pad on each of five tentacles, then the eye. On a ride with a stretch under the sea
 * (`dragSpan`, #1376) two more tentacles grip the rails where they meet it and haul them under, and the head hangs over
 * that stretch, eye down, opening and shutting; anywhere else, or once the rider is out again, it surfaces after the pads.
 */
export default function Kraken(props: BossProps) {
  const { track, groundFn } = props
  const runSeed = useGameStore((s) => s.runSeed)
  const segmentsRef = useRef<THREE.InstancedMesh>(null)
  const foamRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.Group>(null)
  const armsRef = useRef<THREE.Mesh>(null)
  const whaleRef = useRef<THREE.Mesh>(null)

  const foamGeo = useMemo(() => createFoamRingGeometry(), [])
  const foam = useMemo(() => createFoamMaterial(ATMOSPHERES.ocean.fogFar * 0.4, ATMOSPHERES.ocean.fogFar), [])
  useDispose(foamGeo, foam.material)
  const whale = useMemo(
    () => ({
      geometry: createWhaleGeometry(RAM.length),
      // Lit a little from within, so its dark back still reads against the head in the murk under the sea.
      material: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: 0x2a4258 }),
    }),
    [],
  )
  useDispose(whale.geometry, whale.material)

  const world = useMemo(
    () => ({ index: buildTrackIndex(track), avoid: seaObstacles(oceanLayout(groundFn, track)), span: dragSpan(track) }),
    [track, groundFn],
  )

  const sim = useMemo(() => {
    const tentacles = Array.from({ length: T.count }, (_, i) => newRun(i * T.stagger, T.sinkS))
    return {
      rng: createRng(runSeed ^ hashString('kraken')),
      tentacles,
      head: newRun(0, H.sinkS),
      headStarted: false,
      /** The first tentacle has tried the Maelstrom's eye (#1378): it rises there once, when the level has one open. */
      eyeTried: false,
      defeatSplashed: false,
      /** The head is over the stretch under the sea; `underDone` once it has left it. */
      under: false,
      underDone: false,
      /** How far it has surfaced at the climb out (`surfacing`). */
      rise: 0,
      /** Its eye along the stretch, `UNDER.lead` ahead of the rider until it is beaten (`fallAlong`). */
      eyeAlong: 0,
      /** Seconds the rider has been under the sea with the head there: the eye's open / shut cycle. */
      underT: 0,
      /** Free the Whale (#1380): the freed whale's ram has set off (#1486), `ramT` its own clock on the eye's. */
      rammed: false,
      ramT: 0,
      ram: { show: false, reach: 0, sink: 0 } as RamFrame,
      lastAlong: -Infinity,
      taken: tentacles.map((r) => r.spot),
      noTaken: [] as Spot[],
      /** `SpotInput.viewHalf`. */
      viewHalf: Infinity,
      chain: createChain(),
      tentacle: { emerge: 0, bend: 0, yaw: 0 } as TentacleFrame,
      headPose: { emerge: 0, y: 0 } as HeadFrame,
    }
  }, [runSeed])

  useFrame(({ clock }) => {
    foam.uTime.value = sceneSeconds(clock.elapsedTime)
  })

  const surface = useCallback(
    (run: Run, kind: 'tentacle' | 'head'): boolean => {
      const input = {
        index: world.index,
        groundFn,
        camera: _camXZ,
        forwardX: _fwd.x,
        forwardZ: _fwd.z,
        rng: sim.rng,
        kind,
        // A tentacle's own old spot is in the list too: it surfaces somewhere new.
        taken: kind === 'tentacle' ? sim.taken : sim.noTaken,
        avoid: world.avoid,
        viewHalf: sim.viewHalf,
      }
      const sea = MAELSTROM_NOW
      const fromEye = kind === 'tentacle' && !sim.eyeTried && sea.radius > 0 && spotAt(run.spot, input, sea.x, sea.z)
      if (kind === 'tentacle') sim.eyeTried = true
      if (fromEye) sea.risen = true
      else if (!pickSpot(run.spot, input)) return false
      run.mode = 'up'
      run.tau = 0
      run.drop = 0
      run.sinkAt = (kind === 'head' ? H.riseS + H.upS : T.riseS + T.upS)
      return true
    },
    [groundFn, world, sim],
  )

  /** False once it has finished sinking. */
  const advance = useCallback((run: Run, dt: number, alive: boolean, upMin: number) => {
    run.tau += dt
    if (run.tau < run.sinkAt && run.tau > upMin) {
      const { x, z } = run.spot
      const outOfNarrow = sideShare(_camXZ, _fwd.x, _fwd.z, sim.viewHalf, x, z, 0) > 1
      if (outOfNarrow || behind(x, z, _camXZ, _fwd.x, _fwd.z) || Math.hypot(x - _cam.x, z - _cam.z) > LEFT_BEHIND) run.sinkAt = run.tau
    }
    if (!alive) run.sinkAt = Math.min(run.sinkAt, run.tau)
    return run.tau < run.sinkAt + run.sinkS
  }, [sim])

  const move = useCallback(
    ({ root, parts, camera, state, dt, age, sinceDefeat, retract, forfeit }: BossFrame) => {
      const segments = segmentsRef.current
      const foamRings = foamRef.current
      const head = headRef.current
      const arms = armsRef.current
      if (!segments || !foamRings || !head || !arms) return
      camera.getWorldPosition(_cam)
      camera.getWorldDirection(_fwd)
      _fwd.y = 0
      if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, -1)
      _fwd.normalize()
      _camXZ.x = _cam.x
      _camXZ.y = _cam.y
      _camXZ.z = _cam.z
      sim.viewHalf = isNarrow(camera) ? 1 / camera.projectionMatrix.elements[0] : Infinity

      const span = world.span
      const along = span ? dragAlong(span, _cam.x, _cam.z) : -Infinity
      // Hauled under with pads still up (#1747): they can't be seen from under the sea, so the arms let go (unscored)
      // and sink, and the head comes under with the rider, its eye the fight from there.
      const letGo = span !== null && !sim.underDone && sinceDefeat < 0 && armsLetGo(span, along, _cam.x, _cam.z)
      // The head moves `root` when it surfaces, before anything is laid relative to it (#264).
      let padsLeft = 0
      for (let i = 0; i < T.count; i++) {
        if (state.hp[i] <= 0) continue
        if (letGo) forfeit(KRAKEN.weakPoints[i].id)
        else padsLeft++
      }
      const headRun = sim.head
      const eyeAlive = state.hp[EYE_INDEX] > 0
      if (padsLeft === 0 && !sim.headStarted) {
        sim.headStarted = true
        headRun.wait = 0.2
      }
      if (!eyeAlive) headRun.sinkS = H.defeatSinkS
      if (sinceDefeat >= 0 && !sim.defeatSplashed) {
        sim.defeatSplashed = true
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2
          splash(headRun.spot.x + Math.cos(a) * H.rx * 0.7, headRun.spot.z + Math.sin(a) * H.rz * 0.7, DEFEAT_TRAUMA, k === 0)
        }
        eventBus.emit(SEA_SPRAY_EVENT, 0)
      }
      // Up on the surface as the rider goes under: it sinks, to come under with them.
      if (letGo && headRun.mode === 'up' && !sim.under) headRun.sinkAt = Math.min(headRun.sinkAt, headRun.tau)
      if (sim.headStarted && headRun.mode === 'waiting' && eyeAlive) {
        headRun.wait -= dt
        if (headRun.wait <= 0) {
          if (span && !sim.underDone && goesUnder(span, along, _cam.x, _cam.z)) {
            // Dragged Under: it rises over the stretch under the sea and stays with the rider along it.
            sim.under = true
            headRun.mode = 'up'
            headRun.tau = 0
            headRun.sinkAt = Infinity
            sim.rise = surfacing(span, along)
            sim.eyeAlong = Math.max(along + UNDER.lead, UNDER.lead / 2)
            headUnder(_under, span, sim.eyeAlong, sim.rise)
            headRun.spot.x = _under.x
            headRun.spot.z = _under.z
            root.position.set(_under.x, 0, _under.z)
            splash(_under.x, _under.z, RISE_TRAUMA, true)
          } else if (surface(headRun, 'head')) {
            root.position.set(headRun.spot.x, 0, headRun.spot.z)
            splash(headRun.spot.x, headRun.spot.z, RISE_TRAUMA, true)
          } else headRun.wait = 0.25
        }
      } else if (sim.under && span) {
        headRun.tau += dt
        // Beaten, it drops back and in to the rails' line as it sinks (#2287), still tipping up if the rider is climbing out (#2075).
        sim.rise = surfacing(span, along)
        sim.eyeAlong = eyeAlive ? Math.max(along + UNDER.lead, UNDER.lead / 2) : fallAlong(sim.eyeAlong, dt)
        headUnder(_under, span, sim.eyeAlong, sim.rise, eyeAlive ? 0 : smooth((headRun.tau - headRun.sinkAt) / headRun.sinkS))
        headRun.spot.x = _under.x
        headRun.spot.z = _under.z
        root.position.set(_under.x, 0, _under.z)
        if (eyeAlive) {
          if (_cam.y < WATER_Y) sim.underT += dt
          // Out of the sea with the eye still open (#2075): it has surfaced beside the rails and fights on there the surface
          // way, sinking once the rider is past it.
          if (along > span.length + SURFACE.follow) {
            sim.under = false
            sim.underDone = true
            headRun.sinkAt = headRun.tau + H.upS
          }
        } else headRun.sinkAt = Math.min(headRun.sinkAt, headRun.tau)
        if (headRun.tau >= headRun.sinkAt + headRun.sinkS) {
          sim.under = false
          sim.underDone = true
          headRun.mode = eyeAlive ? 'waiting' : 'gone'
          headRun.wait = H.gapS
        }
      } else if (headRun.mode === 'up' && !advance(headRun, dt, eyeAlive, H.riseS)) {
        headRun.mode = eyeAlive ? 'waiting' : 'gone'
        headRun.wait = H.gapS
      }
      // A run that freed the whale (#1380): it sets off as the eye's first open stretch runs out, and the ram holds it open.
      const ramWas = sim.ramT
      if (sim.rammed) sim.ramT += dt
      else if (eyeAlive && sim.under && sim.underT >= RAM.at - RAM.chargeS && useGameStore.getState().whaleFreed) {
        sim.rammed = true
        sim.ramT = sim.underT
      }
      // Over the stretch under the sea it shuts every few seconds, counted from when the rider goes under.
      const eyeShutNow = eyeAlive && sim.under && eyeShutUnder(sim.underT, sim.rammed)
      const pose = headFrame(sim.headPose, headRun.mode === 'up' ? headRun.tau : -1, headRun.sinkAt, headRun.sinkS)
      const eyeOut = headRun.mode === 'up' && pose.emerge > EYE_OUT_EMERGE
      // Parked below the sea (the head waiting or still rising), the eye is shut too (#2182): nothing to shoot, so the
      // chain holds as through its other lulls (#2170) instead of running out while the head surfaces.
      retract('eye', eyeAlive && (eyeShutNow || !eyeOut))
      const ox = root.position.x
      const oz = root.position.z

      for (let i = 0; i < T.count; i++) {
        const run = sim.tentacles[i]
        const alive = state.hp[i] > 0 && !letGo
        const pad = parts.get(KRAKEN.weakPoints[i].id)

        if (run.mode === 'waiting') {
          run.wait -= dt
          if (run.wait <= 0) {
            if (!alive) run.mode = 'gone'
            else if (surface(run, 'tentacle')) splash(run.spot.x, run.spot.z, RISE_TRAUMA, false)
            else run.wait = 0.4
          }
        }
        let impact = false
        if (run.mode === 'up') {
          const prev = run.tau
          if (!advance(run, dt, alive, T.riseS)) {
            run.mode = alive ? 'waiting' : 'gone'
            run.wait = T.gapS
            // The arm has left the Maelstrom's eye, which falls open again (#2649).
            if (run.spot.x === MAELSTROM_NOW.x && run.spot.z === MAELSTROM_NOW.z) MAELSTROM_NOW.risen = false
          } else impact = slamImpactBetween(prev, run.tau, run.sinkAt, i)
        }
        // The last pad stays open through its slam, as the Medusa's crown snake does: with one pad left a shut one is
        // nothing to shoot (#1376's pacing).
        retract(KRAKEN.weakPoints[i].id, alive && padsLeft > 1 && run.mode === 'up' && padShut(run.tau, run.sinkAt, i))

        const base = i * T.segments
        if (run.mode !== 'up') {
          for (let k = 0; k < T.segments; k++) segments.setMatrixAt(base + k, ZERO)
          foamRings.setMatrixAt(i, ZERO)
          if (pad) pad.position.set(0, PARKED_Y, 0)
          continue
        }

        const f = tentacleFrame(sim.tentacle, run.tau, run.sinkAt, i)
        // Where its waterline and its pad at full height fall in the view: on the run in to the Maelstrom the pad stood
        // over the aim, so the arm stands lower in the water (#2031).
        const waterY = _p.set(run.spot.x, 0, run.spot.z).project(camera).y
        _p.set(run.spot.x, PAD_LOW.top, run.spot.z).project(camera)
        run.drop = padDrop(run.drop, waterY, _p.z < 1 ? _p.y : 0, dt)
        const chain = layChain(sim.chain, f.emerge - run.drop, f.bend)
        const cy = Math.cos(f.yaw)
        const sy = Math.sin(f.yaw)
        const dx = run.spot.outX * cy - run.spot.outZ * sy
        const dz = run.spot.outX * sy + run.spot.outZ * cy
        const px = run.spot.x - ox
        const pz = run.spot.z - oz
        const foamR = layTentacle(segments, i, chain, dx, dz, px, pz, pad)
        if (pad && alive) {
          const out = pad.position.y > 0 && f.emerge > 0.25
          pad.visible = out
          if (!out) pad.position.y = PARKED_Y
        }
        if (impact) {
          const reach = chain.u[T.segments]
          const sx = run.spot.x + dx * reach
          const sz = run.spot.z + dz * reach
          splash(sx, sz, SLAM_TRAUMA, true)
          // Thrown at the lens on the side of the view it landed on (the view's right is (−fz, fx)).
          eventBus.emit(SEA_SPRAY_EVENT, (sx - _cam.x) * -_fwd.z + (sz - _cam.z) * _fwd.x < 0 ? -1 : 1)
        }
        const wash = run.tau < T.riseS ? (1 - run.tau / T.riseS) * 60 : 0
        foamRings.setMatrixAt(i, foamR > 0 ? _m.makeScale(foamR * 1.1 + wash, 1, foamR * 1.1 + wash).setPosition(px, 0, pz) : ZERO)
      }

      // The grip (#1376): two tentacles over the rails where they meet the sea, hauling them under as the rider goes. Laid
      // by ride distance even after a defeat mid-grip, so they finish the haul; only the alive boss groans and slams.
      if (span && sinceDefeat < 0) {
        if (sim.lastAlong < GRIP.riseFrom && along >= GRIP.riseFrom) {
          sfx().bossArrival(placeSound(_p.set(span.x, 0, span.z)))
          splash(span.x, span.z, RISE_TRAUMA, false)
        }
        if (sim.lastAlong < 0 && along >= 0) {
          splash(span.x, span.z, SLAM_TRAUMA, true)
          eventBus.emit(SEA_SPRAY_EVENT, 0)
        }
      }
      sim.lastAlong = along
      for (let g = 0; g < 2; g++) {
        const i = T.count + g
        const f = span ? gripFrame(sim.tentacle, along - g * GRIP.stagger) : null
        if (!span || !f || f.emerge <= 0) {
          for (let k = 0; k < T.segments; k++) segments.setMatrixAt(i * T.segments + k, ZERO)
          foamRings.setMatrixAt(HEAD_FOAM + 1 + g, ZERO)
          continue
        }
        // Either side of the rails, leaning over them: the rails' left is (−dirZ, dirX).
        const side = g === 0 ? GRIP.side : -GRIP.side
        const px = span.x + span.dirX * g * GRIP.stagger - span.dirZ * side - ox
        const pz = span.z + span.dirZ * g * GRIP.stagger + span.dirX * side - oz
        const sign = Math.sign(side)
        const foamR = layTentacle(segments, i, layChain(sim.chain, f.emerge, f.bend), span.dirZ * sign, -span.dirX * sign, px, pz, undefined)
        foamRings.setMatrixAt(HEAD_FOAM + 1 + g, foamR > 0 ? _m.makeScale(foamR * 1.1, 1, foamR * 1.1).setPosition(px, 0, pz) : ZERO)
      }

      const eye = parts.get('eye')
      const hx = headRun.spot.x - root.position.x
      const hz = headRun.spot.z - root.position.z
      const under = sim.under && span !== null
      const facing = Math.atan2(_cam.x - headRun.spot.x, _cam.z - headRun.spot.z)
      const yaw = under ? turnToward(Math.atan2(-span.dirX, -span.dirZ), facing, sim.rise) : facing
      const headY = (under ? _under.y : 0) + pose.y
      const tilt = under ? UNDER.tilt * (1 - sim.rise) : 0
      head.visible = headRun.mode === 'up'
      KRAKEN_SKIN_KEY.value = under ? UNDER_KEY * (1 - sim.rise) : 0
      head.position.set(hx, headY, hz)
      head.rotation.set(tilt, yaw, 0, 'YXZ')
      arms.visible = head.visible
      arms.position.set(hx + Math.sin(yaw) * SPRAWL.out, pose.y + SPRAWL.y, hz + Math.cos(yaw) * SPRAWL.out)
      arms.rotation.y = yaw
      // No foam ring while the head hangs over the rider under the sea: seen from under it, it washed the view white (#2123).
      foamRings.setMatrixAt(HEAD_FOAM, headRun.mode === 'up' && !(under && sim.rise === 0) ? _m.makeScale(H.rx * 0.92, 1, H.rx * 0.92).setPosition(hx, 0, hz) : ZERO)
      if (eye) {
        if (eyeAlive) eye.visible = headRun.mode === 'up'
        if (eyeOut) {
          const off = tippedEye(_eyeOff, tilt)
          eye.position.set(hx + Math.sin(yaw) * off.out, headY + off.y, hz + Math.cos(yaw) * off.out)
          // It watches the rider: tipped down with the head under the sea it looked past them, showing its lid (#2123).
          eye.lookAt(_cam)
        } else eye.position.set(0, PARKED_Y, 0)
        eye.scale.y = eyeShutNow ? EYE_SHUT_SCALE : 1
        if (eyeAlive) KRAKEN_EYE_MAT.emissiveIntensity = 0.9 + 0.5 * Math.sin(headRun.tau * 6)
      }
      KRAKEN_PAD_MAT.emissiveIntensity = 1.1 + 0.35 * Math.sin(age * 5)

      // The ram (#1486): out of the deep beside the eye, nose first into the head's face, then backing off and sinking.
      const ram = ramFrame(sim.ram, sim.rammed ? sim.ramT : -1)
      const whaleMesh = whaleRef.current
      if (whaleMesh) whaleMesh.visible = ram.show && span !== null
      if (whaleMesh && ram.show && span) {
        const sx = span.dirZ
        const sz = -span.dirX
        const ex = headRun.spot.x - span.dirX * (UNDER_EYE.out + RAM.hitFront)
        const ez = headRun.spot.z - span.dirZ * (UNDER_EYE.out + RAM.hitFront)
        _ramTo.set(ex + sx * RAM.hitSide, RAM.hitY, ez + sz * RAM.hitSide)
        _ramFrom.set(ex + sx * (RAM.hitSide + RAM.fromSide), RAM.hitY - RAM.fromBelow, ez + sz * (RAM.hitSide + RAM.fromSide))
        if (ramHitBetween(ramWas, sim.ramT)) {
          getExplosionPool()?.explode(_ramTo, WHALE_RAM_DEATH_STYLE)
          eventBus.emit(CAMERA_TRAUMA_EVENT, RAM_TRAUMA[0], RAM_TRAUMA[1])
          sfx().whaleRam(placeSound(_ramTo))
          if (isE2E) e2eWhale.rammed = true
        }
        // Nose to `_p` along the path; the body half a length back from it, facing the head throughout.
        _p.lerpVectors(_ramFrom, _ramTo, ram.reach)
        _p.y -= ram.sink * RAM.sinkBy
        _ramTo.sub(_ramFrom).normalize()
        whaleMesh.position.copy(_p).addScaledVector(_ramTo, -RAM.length / 2)
        whaleMesh.lookAt(_p)
      }
      if (isE2E) e2eWhale.ramHeld = eyeAlive && sim.rammed && sim.under && sim.underT >= RAM.at && sim.underT < RAM.at + RAM.holdS

      segments.instanceMatrix.needsUpdate = true
      // Its bounds change every frame; recomputed only when something asks (the e2e box).
      segments.boundingBox = null
      foamRings.instanceMatrix.needsUpdate = true
    },
    [sim, surface, advance, world],
  )

  const body = (
    <>
      <instancedMesh ref={segmentsRef} args={[KRAKEN_SEGMENT_GEO, KRAKEN_SKIN_MAT, SEGMENT_COUNT]} frustumCulled={false} />
      <group ref={headRef}>
        <mesh geometry={KRAKEN_HEAD_GEO} material={KRAKEN_SKIN_MAT} />
      </group>
      <mesh ref={armsRef} geometry={KRAKEN_ARMS_GEO} material={KRAKEN_SKIN_MAT} />
    </>
  )
  // After the water (renderOrder 0), which writes no depth.
  const rigging = (
    <instancedMesh ref={foamRef} args={[foamGeo, foam.material, ARMS + 1]} frustumCulled={false} renderOrder={1} />
  )

  return (
    <BossBase
      {...props}
      spec={KRAKEN}
      move={move}
      body={body}
      rigging={rigging}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={EXIT_SECONDS}
      deathStyle={KRAKEN_SPLASH_DEATH_STYLE}
    >
      <mesh ref={whaleRef} name="ramming-whale" geometry={whale.geometry} material={whale.material} visible={false} />
    </BossBase>
  )
}
