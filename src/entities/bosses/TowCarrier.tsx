import { useContext, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameClockStep } from '@/core/gameClock'
import { eventBus } from '@/core/EventBus'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { rideProgress } from '@/track/rideProgress.hot'
import type { ArcTable } from '@/track/arcLength'
import type { TowMechanic } from '@/track/mechanics'
import { BLIMP_LAYOUT } from './bossSpecs'
import {
  BLIMP_CABLE_MAT, BLIMP_GONDOLA_GEO, BLIMP_GONDOLA_MAT, BLIMP_GRAPPLE_GEO, BLIMP_HOOK_GEO, BLIMP_HULL_GEO, BLIMP_HULL_MAT, BLIMP_PROP_AT, BLIMP_PROP_GEO,
} from './blimpAssets'
import { flatForward } from './bossAim.hot'
import { leadHeading, type LeadTiming } from './bossCycle.hot'
import { towStage } from './blimpMotion.hot'
import { BLIMP_HANDOFF, BLIMP_TOW, escapeClimb, grappleReach, hangGrapple, towAnchor, whipProgress } from './blimpTow.hot'
import { BLIMP_GRAPPLE_EVENT, BLIMP_RELEASE_EVENT, BLIMP_SET_DOWN_EVENT } from '@/track/towCatch.hot'

/**
 * It sails in from `APPROACH_AHEAD` units in front of the rider and `APPROACH_ABOVE` it, `APPROACH_TRACK` units of track before the tow, and is on
 * its tow place by the "Hold on!" (`BLIMP_TOW.holdOn`); the terrain stays `APPROACH_CLEARANCE` under it.
 */
const APPROACH_TRACK = 1100
const APPROACH_AHEAD = 1500
const APPROACH_ABOVE = 320
const APPROACH_CLEARANCE = 220
/** Once it has set the car down and let go (`BLIMP_HANDOFF`, #1890) it climbs away, gone `leave` s after the set-down. */
const LEAVE_SECONDS = 6
const HEADING: LeadTiming = { rateTau: 0.6, headingTau: 0.4, lead: 0.4 }
const PROP_SPIN = 14
const { hullX, gondolaY } = BLIMP_LAYOUT
/** Shots pass it, as they do the Golden Blimp's cables: it is no target and hides none. */
const SEE_THROUGH = { seeThrough: true }

const _fwd = new THREE.Vector3()
const _eye = new THREE.Vector3()
const _look = new THREE.Vector3()
const _far = new THREE.Vector3()
const _anchor = new THREE.Vector3()

export interface TowCarrierProps {
  tow: TowMechanic
  track: ArcTable
}

/**
 * The blimp that carries the car over the tow when no Golden Blimp fights over it (#1501: a Grand Tour stage keeps only
 * the last world's boss): the Golden Blimp's hull, gondola and grapple, flown on its tow place, never a target.
 */
export default function TowCarrier({ tow, track }: TowCarrierProps) {
  const heightFn = useContext(TerrainContext)
  const root = useRef<THREE.Group>(null)
  const prop = useRef<THREE.Mesh>(null)
  const grapple = useRef<THREE.Mesh>(null)
  const hook = useRef<THREE.Mesh>(null)
  const [step] = useState(gameClockStep)

  const fly = useMemo(() => {
    let placed = false
    const h = { x: 0, z: 0, rate: 0, lastX: 0, lastZ: 0 }
    let heldOn = false
    /** Whether its hook has locked on to the car this run. */
    let caught = false
    let age = 0
    /** Seconds since the car went back on the rails. */
    let left = 0
    /** Whether it has set the car down on the rails, and let it go, this run. */
    let setDown = false
    let released = false

    return (camera: THREE.Camera) => {
      const g = root.current
      if (!g) return
      const dt = step()
      const t = rideProgress()
      const approachFrom = tow.from - APPROACH_TRACK / track.length
      const holdOn = BLIMP_TOW.holdOn / track.length
      const stage = towStage(t, tow.from, tow.to, holdOn)
      if (t < approachFrom || (stage === 'after' && left > LEAVE_SECONDS)) {
        // Before it comes (a restart rides back here) and once it has gone.
        g.visible = false
        if (t < approachFrom) {
          placed = heldOn = caught = setDown = released = false
          age = left = 0
        }
        return
      }
      g.visible = true
      age += dt
      if (stage === 'after') {
        if (caught && !setDown) {
          setDown = true
          eventBus.emit(BLIMP_SET_DOWN_EVENT)
        }
        left += dt
      }
      if (stage !== 'before' && !heldOn) {
        heldOn = true
        eventBus.emit('wave:incoming', 'Hold on!')
      }

      flatForward(camera, _fwd)
      leadHeading(h, _fwd.x, _fwd.z, dt, !placed, HEADING)
      camera.getWorldPosition(_eye)
      towAnchor(_anchor, _eye, h.x, h.z, camera.getWorldDirection(_look), hullX)
      if (stage === 'before') {
        // Sailing in: from far ahead and high to its tow place, eased to rest there.
        const a = THREE.MathUtils.smoothstep(t, approachFrom, tow.from - holdOn)
        _far.set(_eye.x + h.x * APPROACH_AHEAD + h.z * hullX, 0, _eye.z + h.z * APPROACH_AHEAD - h.x * hullX)
        _far.y = Math.max(_eye.y + APPROACH_ABOVE, heightFn(_far.x, _far.z) + APPROACH_CLEARANCE)
        _anchor.lerpVectors(_far, _anchor, a)
      }
      _anchor.y += escapeClimb(left - BLIMP_HANDOFF.hold)

      if (!placed) {
        g.position.copy(_anchor)
        placed = true
      } else {
        g.position.x = _anchor.x
        g.position.z = _anchor.z
        g.position.y += (_anchor.y - g.position.y) * (1 - Math.exp(-dt / BLIMP_TOW.blendTau))
      }
      g.rotation.set(Math.sin(age * 0.5) * 0.03, Math.atan2(-h.x, -h.z), Math.sin(age * 0.7) * 0.03)
      if (prop.current) prop.current.rotation.x += PROP_SPIN * dt

      if (stage === 'carried' && !caught) {
        caught = true
        eventBus.emit(BLIMP_GRAPPLE_EVENT)
      }
      // Its line drops to the car through the "Hold on!" and takes it as the rails end (#1888); it holds the car onto the
      // rails at the tow's end and lets go, the line whipping up as it reels in (#1890).
      const whip = whipProgress(left)
      if (whip > 0 && caught && !released) {
        released = true
        eventBus.emit(BLIMP_RELEASE_EVENT)
      }
      const reach = stage === 'before' ? 0 : grappleReach(t, tow.from, BLIMP_TOW.drop / track.length)
      if (grapple.current && hook.current) hangGrapple(grapple.current, hook.current, g, _eye, h.x, h.z, tow.cable, reach, whip)
    }
  }, [heightFn, step, tow, track])
  useFrame(({ camera }) => fly(camera))

  return (
    <>
      <group ref={root} visible={false}>
        <mesh geometry={BLIMP_HULL_GEO} material={BLIMP_HULL_MAT} userData={SEE_THROUGH} />
        <mesh ref={prop} geometry={BLIMP_PROP_GEO} material={BLIMP_HULL_MAT} position={BLIMP_PROP_AT} userData={SEE_THROUGH} />
        <mesh geometry={BLIMP_GONDOLA_GEO} material={BLIMP_GONDOLA_MAT} position={[hullX, gondolaY, 0]} userData={SEE_THROUGH} />
      </group>
      <mesh ref={grapple} geometry={BLIMP_GRAPPLE_GEO} material={BLIMP_CABLE_MAT} visible={false} userData={SEE_THROUGH} />
      <mesh ref={hook} geometry={BLIMP_HOOK_GEO} material={BLIMP_CABLE_MAT} visible={false} userData={SEE_THROUGH} />
    </>
  )
}
