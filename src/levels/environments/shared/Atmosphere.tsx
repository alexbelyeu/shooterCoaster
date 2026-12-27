import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import SkyDome, { createSkyMaterial, setSkyUniforms } from '../SkyDome'
import type { AtmosphereConfig } from '../atmosphere'
import { markStartup } from '@/core/startupMarks'
import type { DarkSectionSpec } from '@/types/level'
import DarkSections from './DarkSections'
import { blendLight, createLiveLight, DUSK } from './dusk'
import type { FogModifiers } from './sceneFog'

/**
 * Bakes the sky into scene.environment once per mount; Phong materials ignore it, so only Standard/Physical reflect.
 * On the frame after the mount, not in the mount's own long frame (#597); `ShaderWarmup` compiles after it.
 */
function SkyEnvironment({ atmosphere }: { atmosphere: AtmosphereConfig }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const prevEnv = scene.environment
    const prevIntensity = scene.environmentIntensity
    let target: THREE.WebGLRenderTarget | null = null
    const bake = requestAnimationFrame(() => {
      const start = performance.now()
      const material = createSkyMaterial()
      setSkyUniforms(material, atmosphere, false)
      // Unit dome: inside the cube camera's default 0.1–100 clip range
      const geometry = new THREE.SphereGeometry(1, 32, 16)
      const bakeScene = new THREE.Scene()
      bakeScene.add(new THREE.Mesh(geometry, material))
      const pmrem = new THREE.PMREMGenerator(gl)
      target = pmrem.fromScene(bakeScene)
      pmrem.dispose()
      geometry.dispose()
      material.dispose()
      target.texture.name = 'SkyEnvironment'
      target.texture.userData.bakeMs = performance.now() - start
      markStartup('envBaked')
      scene.environment = target.texture
      scene.environmentIntensity = atmosphere.envIntensity
    })
    return () => {
      cancelAnimationFrame(bake)
      scene.environment = prevEnv
      scene.environmentIntensity = prevIntensity
      target?.dispose()
    }
  }, [gl, scene, atmosphere])
  return null
}

/**
 * Sky dome, its baked env map, hemisphere + sun lights and fog for one biome (see atmosphere.ts), dimmed in the track's dark
 * sections. The kinds of light, the fog and the baked env map's size are in every material's program: `levelStandIn`
 * (`canvas/sharedPrograms.ts`) copies them, so change both. A biome with a `dusk` blends its lights, the env map's strength and its fog colour towards it by `DUSK` (`shared/dusk.ts`) every frame; the
 * dark sections dim that blend, not the biome's own light.
 */
export default function Atmosphere({
  atmosphere,
  fogRef,
  darkSections,
}: {
  atmosphere: AtmosphereConfig
  fogRef: RefObject<THREE.Fog | null>
  /** The track's dark sections and the fog modifiers they publish into. */
  darkSections?: { sections: readonly DarkSectionSpec[]; fog: FogModifiers }
}) {
  const hemiRef = useRef<THREE.HemisphereLight>(null)
  const sunRef = useRef<THREE.DirectionalLight>(null)
  const sunPosition = useMemo<[number, number, number]>(() => {
    const [x, y, z] = atmosphere.sunDirection
    const len = Math.hypot(x, y, z) || 1
    return [(x / len) * 1000, (y / len) * 1000, (z / len) * 1000]
  }, [atmosphere])
  const live = useMemo(() => blendLight(atmosphere, 0, createLiveLight()), [atmosphere])
  const hasDusk = !!atmosphere.dusk
  const lit = !darkSections?.sections.length

  useFrame(({ scene }) => {
    if (!hasDusk) return
    blendLight(atmosphere, DUSK.value, live)
    const sun = sunRef.current
    if (sun) {
      const [x, y, z] = live.sunDirection
      sun.position.set(x, y, z).setLength(1000)
      if (lit) {
        sun.color.setHex(live.sunLightColor)
        sun.intensity = live.sunLightIntensity
      }
    }
    // With dark sections they set the rest each frame, from `live`.
    if (!lit) return
    const hemi = hemiRef.current
    if (hemi) {
      hemi.color.setHex(live.hemiSkyColor)
      hemi.groundColor.setHex(live.hemiGroundColor)
      hemi.intensity = live.hemiIntensity
    }
    // Null until the bake lands, on the frame after the mount.
    if (scene.environment) scene.environmentIntensity = live.envIntensity
    fogRef.current?.color.setHex(live.horizon)
  })

  return (
    <>
      {/* Sky + atmosphere (per-biome, see atmosphere.ts) */}
      {!atmosphere.enclosed && <SkyDome atmosphere={atmosphere} />}
      <SkyEnvironment atmosphere={atmosphere} />

      {/* Lighting: tinted hemisphere ambient + coloured sun */}
      <hemisphereLight
        ref={hemiRef}
        args={[atmosphere.hemiSkyColor, atmosphere.hemiGroundColor, atmosphere.hemiIntensity]}
      />
      <directionalLight
        ref={sunRef}
        position={sunPosition}
        color={atmosphere.sunLightColor}
        intensity={atmosphere.sunLightIntensity}
      />

      {/* Fog — colour is the dome's horizon colour (single source of truth) */}
      <fog
        ref={fogRef}
        attach="fog"
        args={[atmosphere.sky.horizon, atmosphere.fogNear, atmosphere.fogFar]}
      />
      {darkSections?.sections.length ? (
        <DarkSections sections={darkSections.sections} atmosphere={atmosphere} light={live} hemiRef={hemiRef} sunRef={sunRef} fogRef={fogRef} fog={darkSections.fog} />
      ) : null}
    </>
  )
}
