import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import type { BiomeFeaturesProps } from '../../shared/types'
import * as THREE from 'three'
import Volcano, { type VolcanoFlood } from '../../Volcano'
import { CONE_HOLE, VOLCANO_SITE, coneCrossings } from '../../volcanoGeometry'
import { createLavaMaterial } from '../../LavaShader'
import { useFbmOctaves } from '@/canvas/useRenderBudget'
import { createLavaRiverGeometries } from './lavaRivers'
import VolcanoPlug from './VolcanoPlug'
import LavaBombs from './LavaBombs'
import Overflow from './Overflow'

const ERUPTION_TRAUMA = 0.8
const ERUPTION_TRAUMA_MS = 3000
/** How far the fog closes in on an eruption (`eruption:start` may pass its own: the Magma Titan's keeps it in view). */
const ERUPTION_FOG_FAR = 200
const RIVER_INTENSITY = 1.7
/** How much hotter the rivers burn per unit of the atmosphere's `lampGlow`: on the Night Ride the lava does the lighting (#994). */
const NIGHT_RIVER_GAIN = 0.4
/** A boss defeated (the Magma Titan): the lava rivers flare once and settle. */
const RIVER_PULSE = { gain: 1.4, seconds: 1.6 }

/**
 * Volcano, its plug on a ride that has one (level 5's uncorking, #1379, `LevelRide.volcanoPlug`: its blow-out starts the eruption), lava rivers and the eruption (camera
 * rumble, fog pulse; the ember burst is the `volcanicAsh` particle preset's boost).
 */
export default function VolcanicFeatures({ heightFn, groundFn, track, speeds, lavaBombs, atmosphere, fog, volcanoPlug, overflow, trees }: BiomeFeaturesProps) {
  const fogPulseRef = useRef({ active: false, startTime: 0, far: ERUPTION_FOG_FAR })
  const riverPulseRef = useRef({ active: false, startTime: 0 })
  const runId = useGameStore((s) => s.runId)
  const riverIntensity = RIVER_INTENSITY * (1 + NIGHT_RIVER_GAIN * (atmosphere.lampGlow ?? 0))

  // Animated molten rock; bright enough that the hot cracks pass the Bloom threshold
  const octaves = useFbmOctaves()
  const lavaRiverMat = useMemo(() => createLavaMaterial(0.08, RIVER_INTENSITY, 'channel', octaves), [octaves])
  const lavaFlowMat = useMemo(() => createLavaMaterial(0.12, 1.8, 'streak', octaves), [octaves])

  const volcanoY = heightFn(VOLCANO_SITE.x, VOLCANO_SITE.z)
  const holes = useMemo(() => coneCrossings(track, volcanoY).map((p) => ({ x: p.x, y: p.y + CONE_HOLE.centreUp, z: p.z })), [track, volcanoY])
  const lavaRiverGeos = useMemo(() => createLavaRiverGeometries(groundFn), [groundFn])
  // The plug's blow-out lights the cone's inside (#1379): VolcanoPlug drives it, the rock's shader draws it.
  const flood = useMemo<VolcanoFlood>(() => ({ uFlood: { value: 0 }, uFloodAt: { value: new THREE.Vector3() } }), [])

  useEffect(() => {
    return () => {
      lavaRiverMat.dispose()
      lavaFlowMat.dispose()
      lavaRiverGeos.forEach(g => g.dispose())
    }
  }, [lavaRiverMat, lavaFlowMat, lavaRiverGeos])

  useEffect(() => {
    const onEruption = (fogFar: unknown) => {
      const pulse = fogPulseRef.current
      pulse.active = true
      pulse.far = typeof fogFar === 'number' ? fogFar : ERUPTION_FOG_FAR
      pulse.startTime = -1 // set from the R3F clock on the next frame
      eventBus.emit(CAMERA_TRAUMA_EVENT, ERUPTION_TRAUMA, ERUPTION_TRAUMA_MS)
    }
    const onBossDefeated = () => {
      riverPulseRef.current.active = true
      riverPulseRef.current.startTime = -1
    }
    eventBus.on('eruption:start', onEruption)
    eventBus.on('boss:defeated', onBossDefeated)
    return () => {
      eventBus.off('eruption:start', onEruption)
      eventBus.off('boss:defeated', onBossDefeated)
    }
  }, [])

  // A new run had no eruption or boss defeat: the last run's fog pulse and river flare end here (#247)
  useEffect(() => {
    fogPulseRef.current.active = false
    riverPulseRef.current.active = false
    lavaRiverMat.uniforms.uIntensity.value = riverIntensity
  }, [runId, lavaRiverMat, riverIntensity])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    lavaRiverMat.uniforms.uTime.value = t
    lavaFlowMat.uniforms.uTime.value = t

    const river = riverPulseRef.current
    if (river.active) {
      if (river.startTime < 0) river.startTime = t
      const u = (t - river.startTime) / RIVER_PULSE.seconds
      if (u >= 1) river.active = false
      lavaRiverMat.uniforms.uIntensity.value = riverIntensity * (1 + (u < 1 ? RIVER_PULSE.gain * Math.sin(u * Math.PI) : 0))
    }

    // Fog pulse (a modifier `BiomeEnvironment` combines): close in over 2s, recover over 8s
    const pulse = fogPulseRef.current
    if (!pulse.active) {
      fog.eruption.far = 1
      return
    }
    if (pulse.startTime < 0) pulse.startTime = t
    const elapsed = t - pulse.startTime
    const closed = pulse.far / atmosphere.fogFar
    if (elapsed < 2) fog.eruption.far = 1 + (closed - 1) * (elapsed / 2)
    else if (elapsed < 10) fog.eruption.far = closed + (1 - closed) * ((elapsed - 2) / 8)
    else {
      fog.eruption.far = 1
      pulse.active = false
    }
  })

  return (
    <>
      <Volcano position={[VOLCANO_SITE.x, volcanoY, VOLCANO_SITE.z]} lavaMaterial={lavaFlowMat} holes={holes} flood={flood} />
      {volcanoPlug && <VolcanoPlug baseY={volcanoY} track={track} flood={flood} />}
      {overflow && <Overflow groundFn={groundFn} track={track} trees={trees} baseY={volcanoY} flowMaterial={lavaFlowMat} octaves={octaves} />}
      {lavaBombs && <LavaBombs spec={lavaBombs} track={track} speeds={speeds} groundFn={groundFn} baseY={volcanoY} />}
      {lavaRiverGeos.map((geo, i) => (
        <mesh
          key={`lava-river-${i}`}
          geometry={geo}
          material={lavaRiverMat}
        />
      ))}
    </>
  )
}
