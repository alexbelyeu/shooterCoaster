import { useMemo } from 'react'
import { gameTime } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import type { BiomeFeaturesProps } from '../../shared/types'
import Pyramid from '../../Pyramid'
import RockArches from '../../RockArches'
import { ARCH_PILLAR_BASE_RADIUS, archFeet, PYRAMID_HALF_BASE, PYRAMID_HEIGHT } from '../../landmarkDimensions'
import { layoutDesert, MESA_CLIFF_RADIUS, MESA_HEIGHT, MESA_SHADOW_RADIUS, MESA_TOP_RADIUS } from './desertLayout'
import DuneSlip from './DuneSlip'
import DustDevils from './DustDevils'
import Haboob from './Haboob'
import { sunVeil } from './haboob.hot'
import { ARCHES, PYRAMID, PYRAMID_PASSAGE } from './landmarks'
import Mesas from './Mesas'
import SunFlare from './SunFlare'
import SunMirror from './SunMirror'
import type { Occluder } from './sunOcclusion'
import { roundCaster, type ShadowCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'

/** The arches never move: their pillar shadows are built once. */
const ARCH_SHADOWS: ShadowCaster[] = ARCHES.flatMap((a) =>
  archFeet(a).map((f) => roundCaster(f.x, f.z, ARCH_PILLAR_BASE_RADIUS * a.scale, 0.5, 1)),
)

/**
 * Desert landmarks, mesas the ride threads between, dust devils, the haboob when the level asks for one (#1363), the dune
 * slip when a wave crosses its foot (#1364), and by
 * day the sun flare and the sun mirror at the Pyramid's west door that lights its dark passage (#1362); torches on the
 * Pyramid at night.
 */
export default function DesertFeatures({ heightFn, groundFn, track, darkSections, atmosphere, haboobAt, duneSlip }: BiomeFeaturesProps) {
  const layout = useMemo(() => layoutDesert(groundFn, track), [groundFn, track])
  // The storm hides the sun on level time (a Boss Rush stage starts past it, in its dusk).
  const veil = useMemo(
    () => (haboobAt === undefined ? undefined : () => sunVeil(haboobAt, gameTime() + useGameStore.getState().runStartAt)),
    [haboobAt],
  )
  const pyramidY = heightFn(PYRAMID.x, PYRAMID.z)

  const occluders = useMemo<Occluder[]>(
    () => [
      { x: PYRAMID.x, z: PYRAMID.z, baseY: pyramidY, topY: pyramidY + PYRAMID_HEIGHT, baseR: PYRAMID_HALF_BASE, topR: 0 },
      // The cliff, not the talus apron.
      ...layout.mesas.map((m) => ({
        x: m.x,
        z: m.z,
        baseY: m.y,
        topY: m.y + MESA_HEIGHT * m.scale,
        baseR: MESA_CLIFF_RADIUS * m.scale,
        topR: MESA_TOP_RADIUS * m.scale,
      })),
    ],
    [layout, pyramidY],
  )

  useContactShadows(
    useMemo<ShadowCaster[]>(
      () => [
        { x: PYRAMID.x, z: PYRAMID.z, halfX: PYRAMID_HALF_BASE, halfZ: PYRAMID_HALF_BASE, yaw: PYRAMID.yaw, spread: 70, strength: 0.5 },
        ...ARCH_SHADOWS,
        ...layout.mesas.map((m) => roundCaster(m.x, m.z, MESA_SHADOW_RADIUS * m.scale, 0.45, 0.35)),
      ],
      [layout],
    ),
  )

  return (
    <>
      <Pyramid position={[PYRAMID.x, pyramidY, PYRAMID.z]} yaw={PYRAMID.yaw} passage={PYRAMID_PASSAGE} lampGlow={atmosphere.lampGlow} />
      <RockArches arches={ARCHES} />
      <Mesas mesas={layout.mesas} />
      <DustDevils devils={layout.devils} groundFn={groundFn} />
      {/* A Night Ride's moon doesn't flare (#880), nor light the tomb. The mirror lights the first dark section, which on
          every desert ride with one (level 2's) is the Pyramid's passage: `SunMirror` aims its beam there. */}
      {!atmosphere.lampGlow && !!darkSections?.length && (
        <SunMirror position={[PYRAMID.x, pyramidY, PYRAMID.z]} yaw={PYRAMID.yaw} darkSections={darkSections} />
      )}
      {!atmosphere.lampGlow && (
        <SunFlare
          sunDirection={atmosphere.sunDirection}
          sunColor={atmosphere.sky.sunColor}
          groundFn={groundFn}
          occluders={occluders}
          dusk={atmosphere.dusk}
          veil={veil}
        />
      )}
      {duneSlip && <DuneSlip site={duneSlip} groundFn={groundFn} />}
      {haboobAt !== undefined && <Haboob insideAt={haboobAt} horizon={atmosphere.sky.horizon} day={!atmosphere.lampGlow} />}
    </>
  )
}
