import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import type { BiomeFeaturesProps } from '../../shared/types'
import CrashPads from './CrashPads'
import FireAlarm from './FireAlarm'
import FlameFire from './FlameFire'
import TheCatch from './TheCatch'
import { NIGHT_LIGHT, SHUTTER, chainLight, headlightsGlsl, partyGlsl, shutterGlsl, withHallGrime, withHoldChalk } from './grimeShader'
import { buildHall, holdGeometry } from './hallGeometry'
import { GYM_SCALE } from './scale'
import { gymShadowCasters } from './shadows'
import { patchShader } from '../../shared/patchShader'
import { useDispose } from '../../shared/useDispose'

/** Light fittings and daylit windows: unlit and over 1, so Bloom picks them up. */
const LIGHT_BOOST = 1.6
/** After hours (a Night Ride's `lampGlow`): the house lights off, what is left of the strip lights' pools and the fittings' glow is the work lights; the Flame still burns. */
const AFTER_HOURS = { pools: 0.15, fittings: 0.2 }

/** The Climbing Gym's hall from Alex's blockout: walls, boulders, the Starr, the building, the holds on every climbing face, the Flame's fire, its fire alarm (#1392), the catch (#1393), the pit's crash pads (#1394), and the contact shadows of everything standing on the floor. */
export default function GymFeatures({ atmosphere, track, speeds }: BiomeFeaturesProps) {
  const afterHours = Math.min(1, atmosphere.lampGlow ?? 0)
  useEffect(() => {
    NIGHT_LIGHT.value = afterHours
    return () => {
      NIGHT_LIGHT.value = 0
    }
  }, [afterHours])
  const hall = useMemo(() => buildHall(), [])
  useContactShadows(useMemo(() => gymShadowCasters(), []))
  const materials = useMemo(
    () => ({
      /**
       * The solid's depth prepass (#1153): its depth alone, drawn first and a hair behind it, so the hall's grime and
       * light run once per pixel and only where nothing is in front, not on every wall, boulder and volume behind
       * the nearest. Its triangles are the solid's; `sceneStats` counts no mesh that writes no colour.
       */
      depth: new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      solid: withHallGrime(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })),
      light: patchShader(
        new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(LIGHT_BOOST, LIGHT_BOOST, LIGHT_BOOST), toneMapped: false }),
        afterHours ? 'gym-light-night' : 'gym-light', { uParty: chainLight.lit, uShutter: SHUTTER },
        { common: 'varying vec3 vHall;', begin_vertex: `vHall = position / ${GYM_SCALE.toFixed(1)};` },
        { common: `${partyGlsl}uniform float uShutter;\nvarying vec3 vHall;`, color_fragment: `diffuseColor.rgb *= party(vec3(1.0));${afterHours ? headlightsGlsl : shutterGlsl}` },
      ),
      glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false }),
      hold: withHoldChalk(new THREE.MeshStandardMaterial({ roughness: 0.75, flatShading: true })),
    }),
    [afterHours],
  )
  const holdShape = useMemo(holdGeometry, [])
  useDispose(hall, materials, holdShape)

  return (
    <>
      <mesh geometry={hall.solid} material={materials.depth} renderOrder={-1} />
      <mesh geometry={hall.solid} material={materials.solid} />
      <mesh geometry={hall.light} material={materials.light} />
      <mesh geometry={hall.glass} material={materials.glass} />
      <StaticInstances matrices={hall.holds.matrices} colors={hall.holds.colors} geometry={holdShape} material={materials.hold} />
      <FlameFire />
      <TheCatch track={track} speeds={speeds} />
      <CrashPads />
      <FireAlarm
        houseLights={1 + (AFTER_HOURS.pools - 1) * afterHours}
        fittings={materials.light}
        fittingsLevel={LIGHT_BOOST * (1 + (AFTER_HOURS.fittings - 1) * afterHours)}
        night={afterHours > 0}
      />
    </>
  )
}
