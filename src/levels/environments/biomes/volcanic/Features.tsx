import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { eventBus } from '@/core/EventBus'
import { levelTime, useGameStore } from '@/store/useGameStore'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import type { BiomeFeaturesProps } from '../../shared/types'
import { mergePainted } from '../../shared/paintedParts'
import { useDispose } from '../../shared/useDispose'
import Volcano from '../../Volcano'
import { CONE_HOLE, VOLCANO_SITE, coneCrossings } from '../../volcanoGeometry'
import { createLavaMaterial } from '../../LavaShader'
import { useFbmOctaves } from '@/canvas/useRenderBudget'
import { createLavaRiverGeometries } from './lavaRivers'
import { CONE_FLOOD, createFlowMaterial, volcanoBaseY } from './volcanoShared'
import { archFalls } from './lavaArch'
import { throatFalls } from './throat'
import { WAKE, wakeFront } from './wake'
import SheetLightning from '../../shared/SheetLightning'
import { sheetLevel } from '../../shared/sheetLightning.hot'
import { ASH_LIGHTNING, ashSheet } from './ashLightning'
import { ASH_GLOW, ashBand, ashGlowLevel, dayGlowLevel } from './ashGlow'
import { sceneSeconds } from '@/testing/e2eState'

const ERUPTION_TRAUMA = 0.8
const ERUPTION_TRAUMA_MS = 3000
/** How far the fog closes in on an eruption (`eruption:start`): the cone's far wall stays in it. */
const ERUPTION_FOG_FAR = 2600
const STARTING = -1
const RIVER_INTENSITY = 1.7
/** How much hotter the rivers burn per unit of the atmosphere's `lampGlow`: on the Night Ride the lava does the lighting (#994). */
const NIGHT_RIVER_GAIN = 0.4
/** A boss defeated (the Magma Titan): the lava rivers flare once and settle. */
const RIVER_PULSE = { gain: 1.4, seconds: 1.6 }

/**
 * Volcano, lava rivers, the lava arch's falls, the lit ash, its lightning by night and the eruption (camera rumble, fog pulse; the ember burst is the `volcanicAsh` particle preset's
 * boost). Level 5's plug, Overflow and lava bombs are its mechanics (`mechanics/`); the plug's blow-out starts the eruption
 * and lights the cone (`CONE_FLOOD`).
 */
export default function VolcanicFeatures({ heightFn, groundFn, track, atmosphere, fog }: BiomeFeaturesProps) {
  // When each pulse started on the R3F clock: null while none runs, `STARTING` until its first frame
  const fogPulse = useRef<number | null>(null)
  const riverPulse = useRef<number | null>(null)
  const runId = useGameStore((s) => s.runId)
  const riverIntensity = RIVER_INTENSITY * (1 + NIGHT_RIVER_GAIN * (atmosphere.lampGlow ?? 0))

  // Animated molten rock; bright enough that the hot cracks pass the Bloom threshold
  const octaves = useFbmOctaves()
  const lavaRiverMat = useMemo(() => createLavaMaterial(0.08, RIVER_INTENSITY, 'channel', octaves), [octaves])
  const lavaFlowMat = useMemo(() => createFlowMaterial(octaves), [octaves])

  const volcanoY = volcanoBaseY(heightFn)
  const holes = useMemo(() => coneCrossings(track, volcanoY).map((p) => ({ x: p.x, y: p.y + CONE_HOLE.centreUp, z: p.z })), [track, volcanoY])
  const lavaRiverGeos = useMemo(() => [mergePainted([...archFalls(), ...throatFalls(volcanoY)]), ...createLavaRiverGeometries(groundFn)], [groundFn, volcanoY])

  useDispose(lavaRiverMat, lavaFlowMat, lavaRiverGeos)

  useEffect(() => {
    const onEruption = () => {
      fogPulse.current = STARTING
      eventBus.emit(CAMERA_TRAUMA_EVENT, ERUPTION_TRAUMA, ERUPTION_TRAUMA_MS)
    }
    const onBossDefeated = () => {
      riverPulse.current = STARTING
    }
    const offs = [eventBus.on('eruption:start', onEruption), eventBus.on('boss:defeated', onBossDefeated)]
    return () => offs.forEach((off) => off())
  }, [])

  // A new run had no eruption or boss defeat: the last run's fog pulse and river flare end here (#247)
  useEffect(() => {
    fogPulse.current = riverPulse.current = null
    lavaRiverMat.uniforms.uIntensity.value = riverIntensity
  }, [runId, lavaRiverMat, riverIntensity])

  useFrame(({ clock }) => {
    const t = sceneSeconds(clock.elapsedTime)
    lavaRiverMat.uniforms.uTime.value = t
    lavaFlowMat.uniforms.uTime.value = t
    WAKE.value = wakeFront(levelTime())

    if (riverPulse.current !== null) {
      if (riverPulse.current < 0) riverPulse.current = t
      const u = (t - riverPulse.current) / RIVER_PULSE.seconds
      if (u >= 1) riverPulse.current = null
      lavaRiverMat.uniforms.uIntensity.value = riverIntensity * (1 + (u < 1 ? RIVER_PULSE.gain * Math.sin(u * Math.PI) : 0))
    }

    // Fog pulse (a modifier `BiomeEnvironment` combines): close in over 2s, recover over 8s
    fog.eruption.far = 1
    if (fogPulse.current === null) return
    if (fogPulse.current < 0) fogPulse.current = t
    const elapsed = t - fogPulse.current
    const closed = ERUPTION_FOG_FAR / atmosphere.fogFar
    if (elapsed < 2) fog.eruption.far = 1 + (closed - 1) * (elapsed / 2)
    else if (elapsed < 10) fog.eruption.far = closed + (1 - closed) * ((elapsed - 2) / 8)
    else fogPulse.current = null
  })

  return (
    <>
      <Volcano position={[VOLCANO_SITE.x, volcanoY, VOLCANO_SITE.z]} lavaMaterial={lavaFlowMat} holes={holes} flood={CONE_FLOOD} />
      {/* The falls (first) draw after the Overflow's lake behind them, the rivers before the lake over them. */}
      {lavaRiverGeos.map((geo, i) => (
        <mesh key={i} geometry={geo} material={lavaRiverMat} renderOrder={+!i} />
      ))}
      <SheetLightning geometry={ashBand} at={ASH_GLOW} level={atmosphere.lampGlow ? ashGlowLevel : dayGlowLevel} ring />
      {!!atmosphere.lampGlow && ASH_LIGHTNING.map((sheet) => (
        <SheetLightning key={sheet.from} geometry={ashSheet} at={sheet} level={(t) => (sheet.peak ?? 1) * sheetLevel(sheet, t)} />
      ))}
    </>
  )
}
