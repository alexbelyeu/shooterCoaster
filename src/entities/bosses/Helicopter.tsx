import { useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { rideProgress } from '@/track/rideProgress.hot'
import { encore } from '@/levels/environments/biomes/city/encore'
import { HELI_CRASH_DEATH_STYLE, HELI_PART_DEATH_STYLE, HELI_SMOKE_DEATH_STYLE } from '@/effects/worldDeathStyles/city'
import { DRONE_BLIND_MAT } from '@/entities/enemies/cityEnemyAssets'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import { currentPhase, isExposed, weakPointHp, type WeakPointSpec } from './bossModel'
import { HELICOPTER, HELI_LAYOUT } from './bossSpecs'
import {
  BEAM_SPREAD, HELI_BEAM_GEO, HELI_BEAM_MAT, HELI_BLADES_GEO, HELI_BODY_GEO, HELI_FIRE_GEO, HELI_FIRE_MAT,
  HELI_HUB_GEO, HELI_HUB_MAT, HELI_MAT,
  HELI_ROTOR_AT, HELI_ROTOR_BLUR_GEO, HELI_ROTOR_BLUR_MAT, HELI_SEARCHLIGHT_GEO, HELI_SPOT_GEO, HELI_SPOT_MAT, HELI_TAIL_ROTOR_GEO,
} from './helicopterAssets'
import { flatForward, lookSlope, leadHeading } from './bossAim.hot'
import { smooth } from './bossCycle.hot'
import {
  FIRE_AT, HELI, HELI_FALL, HELI_HEADING, LAMP_DODGE, LIMP, STATIONS, STATION_TAU, TAIL_ON, anchorAt,
  beamSpot, climbFloor, climbOutHeight, damageStage, dropInHeight, faceDown, fallOut, heliPose, hubShut,
  lungePitch, orbitAt, orbitWeight, roofStation, spotAt, takeStation, turnCircle, type BeamSpot, type HeliPose, type StationPlace, type TurnCircle,
} from './helicopterMotion.hot'

/** The beam's opacity once it has swept in; it fades in over the tell. */
const BEAM_OPACITY = 0.8
/** Its engine fire's length with the hub all but gone. */
const FIRE_LENGTH = 270
const HUB_HP = HELICOPTER.weakPoints.find((w) => w.id === 'hub')!.hp
const LAMP_HP = HELICOPTER.weakPoints.find((w) => w.id === 'searchlight')!.hp
/** The crash: once it is this near the street under it. */
const CRASH_CLEARANCE = 30

const _fwd = new THREE.Vector3()
const _cam = new THREE.Vector3()
const _anchor = new THREE.Vector3()
const _lamp = new THREE.Vector3()
const _spot = new THREE.Vector3()
const _at = new THREE.Vector3()
const _orbit = new THREE.Vector3()
const _turn: TurnCircle = { x: 0, z: 0, radius: Infinity, tx: 0, tz: -1 }
const _pose: HeliPose = { dy: 0, pitch: 0, roll: 0, yaw: 0, drop: 0 }
const _beam: BeamSpot = { ahead: 0, side: 0 }

/** Lays the beam from the lamp at `from` onto the street at `to`, its spot where it lands. */
function layBeam(beam: THREE.Group, cone: THREE.Object3D, pool: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  const length = from.distanceTo(to)
  beam.visible = true
  cone.position.copy(from)
  cone.lookAt(to)
  cone.scale.setScalar(length)
  pool.position.copy(to)
  pool.scale.setScalar(length * BEAM_SPREAD)
}

const searchlight = <mesh geometry={HELI_SEARCHLIGHT_GEO} material={HELI_MAT} />
const tailRotor = <mesh geometry={HELI_TAIL_ROTOR_GEO} material={HELI_MAT} />
const hub = <mesh geometry={HELI_HUB_GEO} material={HELI_HUB_MAT} />

function renderWeakPoint(w: WeakPointSpec) {
  if (w.id === 'searchlight') return searchlight
  if (w.id === 'tail-rotor') return tailRotor
  return hub
}

/**
 * Neon Metropolis finale (#325): a helicopter drops in over the street ahead, its searchlight sweeping the track. Shoot
 * out the searchlight and the tail rotor (it yaws about without it), then the main rotor's hub: it spins down into the
 * street trailing smoke and crashes in sparks. Each loss brings it closer and shows (#2651): the dead searchlight swings
 * loose, it smokes, lists over and burns.
 */
export default function Helicopter(props: BossProps) {
  const { groundFn, track } = props
  const camera = useThree((s) => s.camera)
  const rotor = useRef<THREE.Group>(null)
  const beam = useRef<THREE.Group>(null)
  const cone = useRef<THREE.Mesh>(null)
  const pool = useRef<THREE.Mesh>(null)
  const deadLamp = useRef<THREE.Group>(null)
  const fire = useRef<THREE.Mesh>(null)

  const { move, tell } = useMemo(() => {
    let placed = false
    const heading = { x: 0, z: -1, rate: 0, lastX: 0, lastZ: -1 }
    let tellAge = 0
    let fallFrom = 0
    let nextSmoke = 0
    let crashed = false
    let exposedAt = -1
    let roofSeconds = 0
    let dodge = 0
    const place: StationPlace = { ...STATIONS[0] }
    let turn: number = TAIL_ON

    // The tell: the beam sweeps in from off the side of the frame, from up where it will drop in from.
    const tell = (dt: number) => {
      if (!beam.current || !cone.current || !pool.current) return
      const first = tellAge === 0
      tellAge += dt
      flatForward(camera, _fwd)
      leadHeading(heading, _fwd.x, _fwd.z, dt, first, HELI_HEADING)
      camera.getWorldPosition(_cam)
      takeStation(anchorAt(_lamp, _cam, heading, 0, groundFn), _cam, heading, 0, STATIONS[0]).y += dropInHeight(tellAge - HELICOPTER.tell.seconds)
      const k = tellAge / HELICOPTER.tell.seconds
      spotAt(_spot, _cam, heading, beamSpot(_beam, tellAge, k), groundFn)
      layBeam(beam.current, cone.current, pool.current, _lamp, _spot)
      // From 0 on the first frame (its step is 0), which also clears a previous fight's opacity off the shared material.
      HELI_BEAM_MAT.opacity = HELI_SPOT_MAT.opacity = BEAM_OPACITY * smooth(k)
    }

    const move = ({ root, parts, camera, state, retract, dt, age, sinceDefeat }: BossFrame) => {
      const fighting = sinceDefeat < 0
      const tailLost = weakPointHp(state, 'tail-rotor') <= 0
      const lampLost = weakPointHp(state, 'searchlight') <= 0
      const hubLeft = weakPointHp(state, 'hub') / HUB_HP
      const stage = damageStage(lampLost, tailLost, hubLeft)
      heliPose(_pose, age, tailLost, sinceDefeat)
      _pose.roll += LIMP.roll * (1 - hubLeft)
      // It fights back (#1059): the hub only in its lunges.
      if (fighting && exposedAt < 0 && currentPhase(state) === 1) exposedAt = age
      const lunging = fighting && exposedAt >= 0
      if (lunging) _pose.pitch += lungePitch(age - exposedAt)
      retract('hub', lunging && hubShut(age - exposedAt))
      const slope = lookSlope(camera.getWorldDirection(_fwd))
      flatForward(camera, _fwd)
      leadHeading(heading, _fwd.x, _fwd.z, dt, !placed, HELI_HEADING)
      camera.getWorldPosition(_cam)
      const t = rideProgress()
      anchorAt(_anchor, _cam, heading, age, groundFn, slope)
      // Out of the canyon ahead of the car's climb, then round the rooftop circuit with it once the hub is the target (#1408)
      _anchor.y = climbOutHeight(_anchor.y, climbFloor(track, t))
      const w = exposedAt >= 0 ? orbitWeight(turnCircle(_turn, track, t).radius) : 0
      if (w > 0) _anchor.lerp(orbitAt(_orbit, _cam, _turn), w)
      const settle = 1 - Math.exp(-dt / STATION_TAU)
      const dodges = tailLost && !lampLost && LAMP_HP - weakPointHp(state, 'searchlight') >= LAMP_DODGE.hits
      const station = dodges ? LAMP_DODGE : STATIONS[tailLost ? stage : 0]
      dodge += (Number(dodges) - dodge) * settle
      if (w >= 1) roofSeconds += dt
      const roof = roofStation(roofSeconds)
      place.near += (station.near + (roof.near - station.near) * w - place.near) * settle
      place.side += (station.side + (roof.side - station.side) * w - place.side) * settle
      place.up += (station.up + (roof.up - station.up) * w - place.up) * settle
      turn += ((tailLost ? 0 : TAIL_ON) - turn) * settle
      _pose.yaw += turn
      takeStation(_anchor, _cam, heading, slope, place)
      if (!fighting) {
        _anchor.x += heading.x * fallOut(sinceDefeat)
        _anchor.z += heading.z * fallOut(sinceDefeat)
      }
      _anchor.y += _pose.dy + dropInHeight(age)

      const k = 1 - Math.exp(-dt / HELI.followTau)
      if (!placed) {
        root.rotation.order = 'YXZ'
        root.position.copy(_anchor)
        placed = true
      } else if (fighting) {
        root.position.lerp(_anchor, k)
        fallFrom = root.position.y
      } else {
        root.position.x += (_anchor.x - root.position.x) * k
        root.position.z += (_anchor.z - root.position.z) * k
        const street = groundFn(root.position.x, root.position.z)
        root.position.y = Math.max(street + CRASH_CLEARANCE, fallFrom - _pose.drop)
        if (!crashed && root.position.y <= street + CRASH_CLEARANCE) {
          crashed = true
          root.visible = false
          getExplosionPool()?.explode(root.position, HELI_CRASH_DEATH_STYLE)
        }
      }
      // Nose (+z) back at the rider, and with its hub the target tipped down to a rider below so the hub on its rotor shows
      // from the climb's foot (#1408).
      if (lunging) _pose.pitch += faceDown(root.position.y - _cam.y, Math.hypot(_cam.x - root.position.x, _cam.z - root.position.z))
      root.rotation.set(_pose.pitch, Math.atan2(-heading.x, -heading.z) + _pose.yaw, _pose.roll)

      const spin = fighting ? 1 : Math.max(0, 1 - sinceDefeat / HELI_FALL.exitSeconds)
      if (rotor.current) rotor.current.rotation.y += HELI.mainRotor * dt * spin
      const tail = parts.get('tail-rotor')
      if (tail) tail.rotation.x += HELI.tailRotor * dt
      HELI_HUB_MAT.emissiveIntensity = isExposed(state, 'hub') ? 1.1 + 0.5 * Math.sin(age * 7) : 0

      root.updateMatrixWorld(true)
      if (deadLamp.current) {
        deadLamp.current.visible = lampLost
        deadLamp.current.rotation.set(LIMP.lampSwing * Math.sin(age * LIMP.lampRate), 0, LIMP.lampSwing * Math.cos(age * LIMP.lampRate * 0.7))
      }
      if (fire.current) {
        fire.current.visible = hubLeft <= FIRE_AT
        fire.current.scale.setScalar(FIRE_LENGTH * (1.3 - hubLeft) * (1 + 0.12 * Math.sin(age * 23)))
      }
      if (!crashed && age >= nextSmoke && stage > 0) {
        nextSmoke = age + LIMP.smokeEvery[stage]
        if (tail) getExplosionPool()?.explode(tail.getWorldPosition(_at), HELI_SMOKE_DEATH_STYLE)
      }

      const lamp = parts.get('searchlight')
      const lit = fighting && weakPointHp(state, 'searchlight') > 0
      if (!beam.current || !cone.current || !pool.current) return
      if (!lit || !lamp) {
        beam.current.visible = false
        return
      }
      spotAt(_spot, _cam, heading, beamSpot(_beam, tellAge + age, 1, dodge), groundFn)
      lamp.lookAt(_spot)
      lamp.getWorldPosition(_lamp)
      layBeam(beam.current, cone.current, pool.current, _lamp, _spot)
      HELI_BEAM_MAT.opacity = HELI_SPOT_MAT.opacity = BEAM_OPACITY
    }

    return { move, tell }
  }, [camera, groundFn, track])

  const body = (
    <>
      <mesh geometry={HELI_BODY_GEO} material={HELI_MAT} />
      <group ref={rotor} position={HELI_ROTOR_AT}>
        <mesh geometry={HELI_BLADES_GEO} material={HELI_MAT} />
        <mesh geometry={HELI_ROTOR_BLUR_GEO} material={HELI_ROTOR_BLUR_MAT} scale={[HELI_LAYOUT.rotorRadius, 1, HELI_LAYOUT.rotorRadius]} />
      </group>
      <group ref={deadLamp} position={HELI_LAYOUT.searchlight} visible={false}>
        <mesh geometry={HELI_SEARCHLIGHT_GEO} material={DRONE_BLIND_MAT} position={[0, -40, 0]} rotation={[Math.PI / 2, 0, 0]} />
      </group>
      <mesh ref={fire} geometry={HELI_FIRE_GEO} material={HELI_FIRE_MAT} position={[0, 30, -20]} rotation={[-2.4, 0, 0]} visible={false} />
    </>
  )

  return (
    <BossBase
      {...props}
      spec={HELICOPTER}
      move={move}
      tell={tell}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={HELI_FALL.exitSeconds}
      deathStyle={HELI_PART_DEATH_STYLE}
      defeatBurst={encore.burst}
    >
      <group ref={beam} visible={false}>
        <mesh ref={cone} geometry={HELI_BEAM_GEO} material={HELI_BEAM_MAT} frustumCulled={false} renderOrder={2} />
        <mesh ref={pool} geometry={HELI_SPOT_GEO} material={HELI_SPOT_MAT} frustumCulled={false} renderOrder={2} />
      </group>
    </BossBase>
  )
}
