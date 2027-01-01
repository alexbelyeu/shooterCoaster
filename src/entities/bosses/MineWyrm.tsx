import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { ECHO_LISTENER, ECHO_PINGS } from '@/combat/echo.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { fallOf, type DeathStyle } from '@/effects/deathStyles'
import { encore } from '@/levels/environments/biomes/mine/encore'
import { WYRM_COIL_DUST_DEATH_STYLE, WYRM_CRYSTAL_DEATH_STYLE, WYRM_DUST_DEATH_STYLE, WYRM_ROCK_DEATH_STYLE } from '@/effects/worldDeathStyles/mine'
import type { WaveRelease } from '@/entities/spawning/waveRelease'
import { CAVE_BOUNDS, HEART_LIGHT } from '@/levels/environments/biomes/mine/caveShell'
import { shake } from './groundBurst'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { currentPhase, hpFraction, type WeakPointSpec } from './bossModel'
import { flatForward, frameAnchor, lookSlope, leadHeading, type LeadHeading } from './bossAim.hot'
import type { LobFlight } from './bossProjectile.hot'
import { useBossProjectiles, type BossProjectileKind } from './bossProjectiles'
import { WYRM_COIL, buildCoil, type CoilFrame } from './wyrmCoil'
import {
  COIL_BEATS, COIL_HEAD, beatOpen, coilAngle, coilFrame, coilHarm, coilPoint, coilPose, coilSegmentS, headDrop, headPose, heartInView,
  placeInView, pulseBetween, pulseTell, type CoilPose,
} from './wyrmCoil.hot'
import { MINE_WYRM, WYRM_ROCK } from './bossSpecs'
import {
  SEGMENT_RADIUS, WYRM_BROW_AT, WYRM_BROW_GEO, WYRM_CRYSTAL_MAT, WYRM_CRYSTAL_SHUT_GEO, WYRM_CYAN_OPEN_GEO, WYRM_EAR_GEO,
  WYRM_EAR_MAT, WYRM_HEAD_GEO, WYRM_HEAD_MAT, WYRM_HEART_GEO, WYRM_JAW_AT, WYRM_JAW_GEO, WYRM_RIDGE_GEO, WYRM_RIDGE_MAT, WYRM_ROCK_GEO, WYRM_SEGMENT_GEO,
  WYRM_STONE_MAT, WYRM_THROAT_GEO, WYRM_THROAT_MAT, WYRM_VIOLET_OPEN_GEO, lightHead,
} from './wyrmAssets'
import { HEART_OUT, WINCE_S, wearFace, type WyrmFace } from './wyrmFace.hot'
import {
  COLONY_FLEES, CRYSTAL_SEGMENTS, HEART_WEAVE, ROOST_POURS, Stage, WYRM, WYRM_DEFEAT, WYRM_HEADING, WYRM_HEART, WYRM_HUNT, WYRM_RISE, WYRM_STAND, archAmount, archWay, biteBetween, bodyBends, bodyPoint, clampToFrame,
  crystalsShut, earFlare, heartDive, heartLight, heartWeave, huntAt, lungeReach, pickLungeTarget, rearAmount, segmentGirth, segmentT, sinkDepth,
  swayAt, tailAt, tellBegan, type ArchWay, type HuntState,
} from './wyrmMotion.hot'

const N = WYRM.segments
/** Its segments' instances: the hunting body's, or the coil's longer chain and the neck to its head (#1414, #2074). */
const COIL_SEGMENTS = WYRM_COIL.neck + WYRM_COIL.segments
const SEGMENTS = Math.max(N, COIL_SEGMENTS)
const CRYSTALS = CRYSTAL_SEGMENTS.length
const UP = new THREE.Vector3(0, 1, 0)
/** Its head's reach behind its snout, where the neck meets the first segment. */
const NECK = SEGMENT_RADIUS * 0.9
/** The coil's weak points by beat, a phase each (`COIL_BEATS`). */
const COIL_PARTS = COIL_BEATS.map((_, beat) => MINE_WYRM.weakPoints.filter((w) => w.phase === beat + 1).map((w) => w.id))
/** The first of each beat's among the weak points: its heart, on a heart beat. */
const COIL_FIRST = COIL_BEATS.map((_, beat) => MINE_WYRM.weakPoints.findIndex((w) => w.phase === beat + 1))
/** A lunge's two back crystals ride on this segment of the neck, at its middle, and the next. */
const BACK_SEGMENT = WYRM_COIL.neck / 2 - 1
/** They stand this much taller than on its hunting body, growing with the lunge. */
const BACK_SIZE = 1.35
/**
 * Rocks fall from rest this far over the camera and pass it `drop` under it: `arc` a quarter of the fall starts them still.
 * They pass `side` wide (#2074: at 95 one filled the view as it came by).
 */
const FALL_HEIGHT = 420
const ROCK_FLIGHT: LobFlight = { flightS: 1.5, arc: (FALL_HEIGHT + 60) / 4, side: 170, drop: 60, overshoot: 0.15, pool: 6 }
/** Where a falling rock leaves the roof: this far ahead of the rider and across. */
const ROCK_AHEAD = 480
const ROCK_ACROSS = 130
const RISE_TRAUMA = [0.45, 900] as const
const BITE_TRAUMA = [0.3, 380] as const
const ROCK_TRAUMA = [0.18, 240] as const
/** The heart's pulse in the coil, and its jaws snapping shut for a lunge, shake the view. */
const PULSE_TRAUMA = [0.35, 500] as const
/** In the coil its rise's and pulses' bursts go off this far behind the heart along the rider's look, past its head (#2074: at the heart their grit and shards flew into the view). */
const BURST_BEHIND = 520
/** How far its head turns from the rider to the sound it hunts. */
const SOUND_TURN = 0.35
/** The heart in the coil faces the last echo this long after it heard it, then the rider again. */
const HEARD_TURN_S = 1.5
/** The heart swells by this much on a pulse's tell. */
const PULSE_SWELL = 0.35
/** Its back crystals burst at these segments of the coil as it goes slack. */
const SLACK_BURSTS = [6, 16, 26, 36] as const
/** Its fall's bursts in turn (`WYRM_DEFEAT.bursts`). */
const FALL_BURSTS = [WYRM_DUST_DEATH_STYLE, WYRM_CRYSTAL_DEATH_STYLE, WYRM_CRYSTAL_DEATH_STYLE, fallOf(encore.burst)]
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
const _view = new THREE.Vector3()
const _face = new THREE.Vector3()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _d = new THREE.Vector3()
const _p = new THREE.Vector3()
const _prev = new THREE.Vector3()
const _s = new THREE.Vector3()
const _up = new THREE.Vector3()
const _right = new THREE.Vector3()
const _rise = new THREE.Vector3()
/** The rider's held view: across, up and ahead of the eye. */
const _frame = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _m = new THREE.Matrix4()

const FROM_P: WaveRelease = { at: _p }

function burst(at: THREE.Vector3, style: DeathStyle, trauma?: readonly [number, number]) {
  getExplosionPool()?.explode(at, style)
  if (trauma) shake(trauma)
}

/** Segment `i` and its ridge at `_p`, turned as `_m`, stretched to reach the last one (`_prev`); leaves `_p` relative to `root` and its turn in `_q`. */
function placeSegment(seg: THREE.InstancedMesh | null, ridge: THREE.InstancedMesh | null, i: number, g: number, root: THREE.Vector3) {
  _q.setFromRotationMatrix(_m)
  _s.set(g, g, Math.max(g, _prev.distanceTo(_p) / (WYRM.segment * 0.95)))
  _prev.copy(_p)
  _p.sub(root)
  _m.compose(_p, _q, _s)
  seg?.setMatrixAt(i, _m)
  ridge?.setMatrixAt(i, _m)
}

/** Stands a back crystal on the segment of girth `g` just laid by `placeSegment`. */
function standOn(part: THREE.Object3D, g: number) {
  part.quaternion.copy(_q)
  part.position.set(0, SEGMENT_RADIUS * g * 0.95, 0).applyQuaternion(_q).add(_p)
}

/** New instance matrices drawn, and its bounds recomputed from them (the boss check measures its width by them). */
function refreshInstances(seg: THREE.InstancedMesh | null, ridge: THREE.InstancedMesh | null) {
  if (!seg || !ridge) return
  seg.instanceMatrix.needsUpdate = ridge.instanceMatrix.needsUpdate = true
  seg.boundingBox = ridge.boundingBox = null
  seg.boundingSphere = ridge.boundingSphere = null
}

/** Haunted Mine finale, first phase (#1337): a blind rock worm that strikes at the newest echo; the rules are in `wyrmMotion.hot.ts`. */
export default function MineWyrm(props: BossProps) {
  const { id, track, groundFn, active } = props
  const camera = useThree((s) => s.camera)
  const segRef = useRef<THREE.InstancedMesh>(null)
  const ridgeRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.Group>(null)
  const rocks = useBossProjectiles(id, ROCK)

  // It listens only while it is in the fight; a Retry or the end of the run stops it.
  useEffect(() => () => {
    ECHO_LISTENER.live = false
    lightHead(0, 0)
    HEART_LIGHT.value = 0
  }, [active])

  const { move, tell } = useMemo(() => {
    const coil = buildCoil(track)!
    let placed = false
    const heading: LeadHeading = { x: 0, z: -1, rate: 0, lastX: 0, lastZ: -1 }
    const hunt: HuntState = { stage: Stage.Idle, k: 0, cycle: -1 }
    const prev: HuntState = { stage: Stage.Idle, k: 0, cycle: -1 }
    let toEcho = false
    const echo = new THREE.Vector3()
    let heardSerial = 0
    let heardAt = -Infinity
    let side = 1
    let sideNow = 1
    const arched: ArchWay = { right: 0, up: 0 }
    let arch = 0
    let throws = 0
    let cracked = false
    let heartAt = -1
    let bursts = 0
    let tellT = 0
    let grit = 0
    const launcher = new THREE.Object3D()
    let coiled = false
    let lastSinceCoil = 0
    let beat = 0
    let beatAt = 0
    let passed = 1
    let swung = 1
    const headNow = { at: new THREE.Vector3(), back: new THREE.Vector3() }
    const headFrom = { at: new THREE.Vector3(), back: new THREE.Vector3() }
    const ring: CoilFrame = { cx: 0, cy: 0, cz: 0, nx: 0, nz: 0, bx: 0, by: 0, bz: 0, inner: 0, half: 0 }
    const coilAt: CoilPose = { radius: 0, away: 0, down: 0 }
    const face: WyrmFace = [0, 0, 0, 0]
    let hp = 1
    let hitAt = -Infinity
    /** Its head and crystals' world places last frame: echoes off these are its own. */
    const places = Array.from({ length: CRYSTALS + 1 }, () => new THREE.Vector3(0, -1e6, 0))

    /** A rock off the roof either side ahead of the car, or a shard thrown from `from` (its heart in the coil). */
    const throwRock = (side: 1 | -1, from?: THREE.Vector3) => {
      if (throws >= WYRM_ROCK.max) return
      const h = heading
      const across = side * ROCK_ACROSS
      if (from) launcher.position.copy(from)
      else launcher.position.set(_cam.x + h.x * ROCK_AHEAD - h.z * across, _cam.y + FALL_HEIGHT, _cam.z + h.z * ROCK_AHEAD + h.x * across)
      launcher.updateMatrixWorld()
      if (rocks.launch(launcher, side)) throws++
    }

    /** Its look this frame (`wearFace`) on its head's first three parts, its ears flared to `flare`. */
    const look = ({ state, age, dt, sinceDefeat }: BossFrame, flare: number, listen: number, strike: number, heart: number) => {
      const slain = sinceDefeat >= 0
      const left = hpFraction(state)
      if (left < hp) hitAt = age
      hp = left
      wearFace(face, dt, listen, strike, slain || age - hitAt < WINCE_S ? 1 : 0, slain ? HEART_OUT : heart)
      for (let i = 0; i < 3; i++) if (headRef.current) headRef.current.children[i].rotation.x = face[i]
      lightHead(flare, face[3])
    }

    // The tell: grit raining from the roof ahead, bats fleeing out of it where the first falls (#2290), and the rock rumbling.
    const tell = (dt: number) => {
      tellT += dt
      if (tellT < grit * TELL_DUST_EVERY_S) return
      const k = grit++
      camera.getWorldPosition(_cam)
      flatForward(camera, _fwd)
      // Nearer, a falling lump could cross the eye and black out the view.
      _p.copy(_cam).addScaledVector(_fwd, 1100 + Math.sin(k * 2.3) * 200)
      _p.x += Math.cos(k * 1.7) * 260
      _p.y += 300
      if (k === 0) eventBus.emit(COLONY_FLEES, FROM_P)
      burst(_p, WYRM_DUST_DEATH_STYLE, k % 2 === 0 ? TELL_RUMBLE : undefined)
    }

    /** Shuts every weak point of the coil but those of `phase`. */
    const showOnly = (retract: BossFrame['retract'], phase: number) => {
      for (const w of MINE_WYRM.weakPoints) if (w.phase > 0) retract(w.id, w.phase !== phase)
    }

    /** ±1: the side it last heard an echo on, else the one its last lunge didn't take. */
    const lungeSide = (age: number) => (age - heardAt < HEARD_TURN_S ? Math.sign(_look.copy(_aim).sub(_cam).dot(_right)) || 1 : -passed)

    // Its body wound round the rails (`wyrmCoil.hot.ts`), its heart held ahead of the car on the helix's inner side.
    const coilRound = (frame: BossFrame, sinceCoil: number) => {
      const { root, parts, state, age, dt, sinceDefeat, retract } = frame
      const fighting = sinceDefeat < 0
      frame.harm = coilHarm(sinceCoil)
      const seg = segRef.current
      const ridge = ridgeRef.current
      camera.getWorldDirection(_view)
      heartInView(root.position, _cam, _view, dt, !coiled)
      // The held view, not the shaken one: its head and neck keep with the heart.
      _view.copy(root.position).sub(_cam).normalize()
      _right.setFromMatrixColumn(camera.matrixWorld, 0)
      _frame.makeBasis(_right, _rise.crossVectors(_right, _view), _view).setPosition(_cam)
      if (!coiled) {
        coiled = true
        lastSinceCoil = sinceCoil
        if (seg) seg.count = COIL_SEGMENTS
        if (ridge) ridge.count = COIL_SEGMENTS
        burst(_p.copy(root.position).addScaledVector(_view, BURST_BEHIND), WYRM_COIL_DUST_DEATH_STYLE, RISE_TRAUMA)
      }
      const clench = fighting ? pulseTell(sinceCoil) : 0
      const pose = coilPose(coilAt, sinceCoil, sinceDefeat, clench)

      // A broken heart or its last back crystal moves it on (#2331): it lunges to `lungeSide`.
      const phase = currentPhase(state)
      if (phase > beat + 1) {
        beat = phase - 1
        beatAt = sinceCoil
        headFrom.at.copy(headNow.at)
        headFrom.back.copy(headNow.back)
        if (!COIL_BEATS[beat].heart) {
          passed = lungeSide(age)
          shake(PULSE_TRAUMA)
        }
      }
      const since = sinceCoil - beatAt
      const opens = COIL_BEATS[beat].heart
      const fit = WYRM_COIL.heartAhead / camera.projectionMatrix.elements[0]
      const lunge = headPose(headNow, headFrom, beat, since, passed, fit)
      if (beat === 0) {
        // Swung to the lunge's side, a quick player's next picture was the same one.
        if (since < HEART_WEAVE.first) swung = lungeSide(age)
        const weave = swung * heartWeave(since)
        headNow.back.x += weave * HEART_WEAVE.turn
        headNow.at.x += weave * (HEART_WEAVE.across * fit + HEART_WEAVE.turn * COIL_HEAD.behind)
        headNow.at.y += Math.abs(weave) * HEART_WEAVE.up
      }
      showOnly(retract, beatOpen(beat, since) ? beat + 1 : 0)
      HEART_LIGHT.value = heartLight(HEART_LIGHT.value, fighting && opens !== null && beatOpen(beat, since), dt)
      root.rotation.set(0, 0, 0)
      root.updateMatrixWorld()
      _d.copy(headNow.at).applyMatrix4(_frame)
      _face.copy(headNow.back).applyMatrix4(_frame).sub(_cam)
      // The heart turns to the last echo (it still hunts by sound), else to the rider, and swells on the tell.
      const heart = opens && parts.get(COIL_PARTS[beat][0])
      if (heart) {
        // In its jaws, `behind` before its head
        _head.copy(_d).addScaledVector(_face, -COIL_HEAD.behind)
        _look.copy(fighting && age - heardAt < HEARD_TURN_S ? _aim : _cam)
        _m.lookAt(_look, _head, UP)
        heart.position.copy(_head).sub(root.position)
        heart.quaternion.setFromRotationMatrix(_m)
        heart.scale.setScalar(1 + PULSE_SWELL * clench)
      }
      const first = COIL_FIRST[beat]
      look(frame, Math.max(clench, lunge), clench, lunge, opens ? (1 - lunge) * state.hp[first] / MINE_WYRM.weakPoints[first].hp : 0)

      // Its head behind the heart, the heart in its jaws (#2074), or across the view; its neck runs back from it to the spiral at
      // the span's end, and the body spirals back from there.
      // Slain, its head slumps nearly twice as far as its coils sink, nose first (#2121).
      _d.y -= fighting ? headDrop(sinceCoil) : pose.down * 1.8
      const head = headRef.current
      if (head) {
        head.position.copy(_d).sub(root.position)
        head.scale.setScalar(WYRM_COIL.headGirth)
        head.lookAt(_look.copy(_cam).setY(_cam.y + COIL_HEAD.lift - pose.away * 4))
      }
      _d.addScaledVector(_face, NECK * WYRM_COIL.headGirth)
      _c.copy(_d).addScaledVector(_face, 420)
      coilPoint(_a, coilFrame(ring, coil, coil.to), coilAngle(coil, coil.to, sinceCoil), pose)
      _b.copy(_a)
      _b.y += 300
      // Lunging, the control point that puts the neck's middle (t = 0.5) at the lunge's `neck`
      const through = COIL_BEATS[beat].lunge ?? COIL_BEATS[beat - 1]?.lunge
      if (through) _b.lerp(placeInView(_p, through.neck, passed, fit).applyMatrix4(_frame).multiplyScalar(8).sub(_a).sub(_d).divideScalar(3).sub(_c), lunge)
      _prev.copy(_d)
      const g = WYRM_COIL.girth
      let next = 0
      for (let i = 0; i < COIL_SEGMENTS; i++) {
        const j = i - WYRM_COIL.neck
        if (j < 0) bodyPoint(_p, _a, _b, _c, _d, 1 - (i + 1) / (WYRM_COIL.neck + 1))
        else {
          const s = coilSegmentS(coil, j)
          coilPoint(_p, coilFrame(ring, coil, s), coilAngle(coil, s, sinceCoil), pose)
        }
        // Never nearer the eye than `clearEye`: a coil passing the car filled the view with its plates.
        if (_p.distanceTo(_cam) < WYRM_COIL.clearEye) _p.sub(_cam).setLength(WYRM_COIL.clearEye).add(_cam)
        // Lunging, its neck's back is turned to the rider
        _up.copy(UP).addScaledVector(_look.copy(_cam).sub(_p).normalize(), j < 0 ? 2 * lunge : 0)
        _m.lookAt(_prev, _p, _up)
        if (next < SLACK_BURSTS.length && SLACK_BURSTS[next] === j) places[1 + (next++ % CRYSTALS)].copy(_p)
        placeSegment(seg, ridge, i, g, root.position)
        const back = opens ? undefined : parts.get(COIL_PARTS[beat][i - BACK_SEGMENT])
        if (back) {
          standOn(back, g)
          back.scale.setScalar(BACK_SIZE * lunge)
        }
      }
      refreshInstances(seg, ridge)
      places[0].copy(root.position)

      if (fighting) {
        // Each pulse jolts the cavern and throws a shard at the car from behind its head.
        if (pulseBetween(lastSinceCoil, sinceCoil)) {
          burst(_p.copy(root.position).addScaledVector(_view, BURST_BEHIND), WYRM_CRYSTAL_DEATH_STYLE, PULSE_TRAUMA)
          throwRock(throws % 2 === 0 ? 1 : -1, _p)
        }
      }
      lastSinceCoil = sinceCoil
    }

    const move = (frame: BossFrame) => {
      const { root, parts, state, dt, age, sinceDefeat, retract } = frame
      const fighting = sinceDefeat < 0
      ECHO_LISTENER.live = fighting
      camera.getWorldPosition(_cam)
      const slope = lookSlope(camera.getWorldDirection(_fwd))
      flatForward(camera, _fwd)
      leadHeading(heading, _fwd.x, _fwd.z, dt, !placed, WYRM_HEADING)
      const h = heading

      Object.assign(prev, hunt)
      if (fighting) huntAt(hunt, age)
      else hunt.stage = Stage.Idle

      if (!cracked && hpFraction(state) < 1) {
        cracked = true
        _p.copy(root.position)
        eventBus.emit(ROOST_POURS.cracks, FROM_P)
      }
      if (currentPhase(state) >= 1 && heartAt < 0) {
        heartAt = age
        // Its plunge for the heart jolts the cavern like a bite: a rock off the roof either side of the car (#2038).
        throwRock(1)
        throwRock(-1)
        _p.copy(root.position)
        eventBus.emit(ROOST_POURS.plunges, FROM_P)
      }
      const sinceHeart = heartAt < 0 ? -1 : age - heartAt
      const diving = heartDive(sinceHeart)

      const now = gameTime()
      if (ECHO_PINGS.serial !== heardSerial) {
        heardSerial = ECHO_PINGS.serial
        if (pickLungeTarget(ECHO_PINGS.list, now, places, _aim)) heardAt = age
      }

      // Defeat: its crystals burst one by one down its back, or its coils as they slide off the helix, as it sinks away into
      // the rock; the fair's confetti last, once its fall is seen (#2121).
      if (!fighting && bursts < WYRM_DEFEAT.bursts && sinceDefeat >= bursts * WYRM_DEFEAT.burstEvery) {
        burst(_p.copy(places[1 + (bursts % CRYSTALS)]), FALL_BURSTS[bursts++])
      }

      // The Coil (#1414): half way through its dive it bursts out of the rock wrapped round the helix's last turns.
      if (sinceHeart >= WYRM_HEART.diveS / 2) {
        coilRound(frame, sinceHeart - WYRM_HEART.diveS / 2)
        rocks.step(dt, camera)
        return
      }

      // It fights back (#1059): its back crystals sink shut through each dive.
      const shut = fighting && (crystalsShut(hunt) || age < WYRM_RISE.openS)
      for (let i = 0; i < CRYSTALS; i++) retract(`crystal-${i}`, shut)
      showOnly(retract, 0)
      if (fighting && tellBegan(prev, hunt)) toEcho = pickLungeTarget(ECHO_PINGS.list, now, places, echo)

      // Where it holds, and where it strikes: the echo it latched, or the car; both kept in the rider's frame.
      frameAnchor(_rest, _cam, h, WYRM.ahead, swayAt(age), WYRM_STAND, groundFn, slope)
      CAVE_BOUNDS.shell?.pullIn(_rest)
      _aim.copy(toEcho ? echo : _cam)
      clampToFrame(_aim, _cam, h)
      CAVE_BOUNDS.shell?.pullIn(_aim)

      if (fighting && tellBegan(prev, hunt)) archWay(arched, _aim, _cam, h, side)
      arch = archAmount(arch, hunt, dt)

      const rear = rearAmount(hunt)
      _head.lerpVectors(_rest, _aim, lungeReach(hunt))
      _head.y += rear * WYRM_HUNT.rear - sinkDepth(age, hunt, sinceDefeat, diving)
      if (!placed) root.position.copy(_head)
      else root.position.lerp(_head, 1 - Math.exp(-dt / WYRM.followTau))
      root.rotation.set(0, 0, 0)
      root.updateMatrixWorld()

      // Hunting, its head turns towards the sound but never off the rider, who can hit it (#2854); rearing, it looks up.
      const hunting = hunt.stage === Stage.Tell || hunt.stage === Stage.Lunge || hunt.stage === Stage.Hold
      _look.copy(_cam)
      if (hunting) _look.lerp(_aim, SOUND_TURN)
      _look.y += rear * 400
      const head = headRef.current
      if (head) {
        head.lookAt(_look)
        _face.set(0, 0, 1).applyQuaternion(head.quaternion)
      }
      const flare = fighting ? earFlare(hunt, age - heardAt) : 0
      const strike = lungeReach(hunt)
      look(frame, flare, flare * (1 - strike), strike, strike)

      // Its body: a curve from its tail in the rock, out on one side ahead, up and over to behind its head.
      if (hunt.stage === Stage.Dive && hunt.k >= 0.5 && prev.k < 0.5) side = -side
      sideNow += (side - sideNow) * (1 - Math.exp(-dt / SIDE_TAU))
      tailAt(_a, _cam, h, sideNow, groundFn)
      _d.copy(root.position).addScaledVector(_face, -NECK)
      bodyBends(_b, _c, _a, _d, _face, h, arched, arch)
      // Its tail goes into the cavern's floor, not its wall: past the wall its back crystals were hidden in the rock (#1345).
      CAVE_BOUNDS.shell?.pullIn(_b)
      _a.set(_b.x, groundFn(_b.x, _b.z) - WYRM.tailUnder, _b.z)
      const seg = segRef.current
      const ridge = ridgeRef.current
      _prev.copy(_d)
      let crystal = 0
      for (let i = 0; i < N; i++) {
        bodyPoint(_p, _a, _b, _c, _d, segmentT(i))
        _m.lookAt(_prev, _p, UP)
        const g = segmentGirth(i)
        placeSegment(seg, ridge, i, g, root.position)
        if (crystal < CRYSTALS && CRYSTAL_SEGMENTS[crystal] === i) {
          const part = parts.get(`crystal-${crystal}`)
          if (part) {
            standOn(part, g)
            part.getWorldPosition(places[crystal + 1])
          }
          crystal++
        }
      }
      refreshInstances(seg, ridge)
      places[0].copy(root.position)

      if (!placed) {
        placed = true
        burst(_p.copy(_rest).setY(groundFn(_rest.x, _rest.z) + 60), WYRM_COIL_DUST_DEATH_STYLE, RISE_TRAUMA)
      }

      if (fighting) {
        // Each bite jolts the cavern and shakes a rock loose either side of the car; a dive throws up grit.
        if (biteBetween(prev, hunt)) {
          burst(_p.copy(root.position), WYRM_COIL_DUST_DEATH_STYLE, BITE_TRAUMA)
          throwRock(1)
          throwRock(-1)
        }
        if (hunt.stage === Stage.Dive && prev.stage !== Stage.Dive) burst(_p.copy(root.position), WYRM_COIL_DUST_DEATH_STYLE)
      }

      rocks.step(dt, camera)
    }

    return { move, tell }
  }, [track, groundFn, camera, rocks])

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    if (w.id.startsWith('heart')) return exposed ? <mesh geometry={WYRM_HEART_GEO} material={WYRM_CRYSTAL_MAT} /> : null
    if (!exposed) return w.phase > 0 ? null : <mesh geometry={WYRM_CRYSTAL_SHUT_GEO} material={WYRM_STONE_MAT} />
    return <mesh geometry={/[13]$/.test(w.id) ? WYRM_VIOLET_OPEN_GEO : WYRM_CYAN_OPEN_GEO} material={WYRM_CRYSTAL_MAT} />
  }, [])

  const body = (
    <>
      <instancedMesh ref={segRef} args={[WYRM_SEGMENT_GEO, WYRM_STONE_MAT, SEGMENTS]} count={N} frustumCulled={false} />
      <instancedMesh ref={ridgeRef} args={[WYRM_RIDGE_GEO, WYRM_RIDGE_MAT, SEGMENTS]} count={N} frustumCulled={false} />
      <group ref={headRef}>
        {/* The parts `WyrmFace` pitches, in its order */}
        <mesh geometry={WYRM_BROW_GEO} material={WYRM_HEAD_MAT} position={WYRM_BROW_AT} />
        <mesh geometry={WYRM_JAW_GEO} material={WYRM_HEAD_MAT} position={WYRM_JAW_AT} />
        <mesh geometry={WYRM_EAR_GEO} material={WYRM_EAR_MAT} />
        <mesh geometry={WYRM_HEAD_GEO} material={WYRM_HEAD_MAT} />
        <mesh geometry={WYRM_THROAT_GEO} material={WYRM_THROAT_MAT} />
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
      deathStyle={WYRM_CRYSTAL_DEATH_STYLE}
    >
      <instancedMesh ref={rocks.ref} args={[WYRM_ROCK_GEO, WYRM_STONE_MAT, ROCK_FLIGHT.pool]} visible={active} frustumCulled={false} count={0} />
    </BossBase>
  )
}
