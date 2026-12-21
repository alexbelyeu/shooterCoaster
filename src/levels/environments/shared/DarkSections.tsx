import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { isFeedbackHeld } from '@/combat/hitFeedback'
import { feedbackSeconds } from '@/testing/e2eState'
import { useGameStore } from '@/store/useGameStore'
import { DARK_LIT, DARKNESS, darkSectionAt, darkSectionDepth, stepFlash } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { DarkLook, DarkSectionSpec } from '@/types/level'
import type { AtmosphereConfig } from '../atmosphere'
import type { LiveLight } from './dusk'
import type { FogModifiers } from './sceneFog'

interface Look {
  light: number
  envIntensity: number
  fogFar: number
  fogColor: number
  /** The colour the hemisphere's sky and ground turn to in the dark (none: they keep theirs). */
  glow?: number
  /** Whether a shot's muzzle flash lights the dark (default true). */
  flash?: boolean
}

/**
 * How each look (`DarkSectionSpec.look`) dims: the hemisphere and sun keep `light` of their intensity, the fog closes to
 * `fogFar` of its far in `fogColor`. The ice cave (#866) keeps more light, turned blue, so its white snowmen still read.
 * Level 9's cloud deck (#1175) is a storm (#2100): the light halved, the fog closed in slate grey, the hemisphere glowing a
 * pale storm blue (its storm clouds over the sky dome, which no fog reaches, and their lightning are the sky biome's, `sky/Features.tsx`). Level 10's cave (#2030) keeps a little more light
 * than the blacklight and closes its fog less and in dim violet, so its lit rock fades into the dark, not into black.
 */
const LOOKS: Record<DarkLook, Look> = {
  blacklight: { light: 0.12, envIntensity: 0.15, fogFar: 0.35, fogColor: 0x0b0814 },
  ice: { light: 0.45, envIntensity: 0.25, fogFar: 0.5, fogColor: 0x0a2240, glow: 0x5fb4ff },
  storm: { light: 0.45, envIntensity: 0.35, fogFar: 0.22, fogColor: 0x3b4356, glow: 0x9eabc8, flash: false },
  cave: { light: 0.3, envIntensity: 0.2, fogFar: 0.6, fogColor: 0x1c1530 },
}

/**
 * The dark lit by sunlight the rider lets in (`DARK_LIT`, level 2's sun mirror, #1362): any look eases toward this as it
 * rises, the light mostly back, the fog opened and gold, the hemisphere's sky and ground turned the sun's gold.
 */
const SUNLIT = { light: 0.8, envIntensity: 0.6, fogFar: 0.85, fogColor: 0x6b4518, glow: 0xffc061 } as const

const FLASH_INTENSITY = 2.2
/**
 * The flash is a spot from the rider's eye, its axis `pitch` radians below the view's forward and its cone `angle` wide
 * either side, so its top edge sits at the view's horizon: it lights the rats and the floor ahead and never a low
 * ceiling, which would strobe at the blaster's rate (#929, the Training Area's cave).
 */
const FLASH_CONE = { pitch: 0.6, angle: 0.6, penumbra: 0.5 } as const
/** The spot's aim in the camera's frame: ahead (-z) and down. */
const FLASH_AIM = new THREE.Vector3(0, -Math.sin(FLASH_CONE.pitch), -Math.cos(FLASH_CONE.pitch))

const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/**
 * A level's dark sections (#752, `TrackParams.darkSections`): while the rider is in one, the hemisphere, sun, sky
 * reflections and fog dim and close in (`darkSectionDepth`, eased at each end) and `DARKNESS` tells the level's own
 * shaders; each shot's muzzle flash lights what is near the rider and below the view's horizon (`FLASH_CONE`). The fog's far is a modifier (`fog.dark`) that
 * `BiomeEnvironment` combines with the others'; its colour, which nothing else changes, is set here. The flash's spot light is always in the scene,
 * at 0 outside the dark, so no material's program changes on the first shot (`ShaderWarmup` compiles them with it).
 * Lit (`DARK_LIT`), every look eases toward `SUNLIT`.
 */
export default function DarkSections({
  sections,
  atmosphere,
  light,
  hemiRef,
  sunRef,
  fogRef,
  fog,
}: {
  sections: readonly DarkSectionSpec[]
  atmosphere: AtmosphereConfig
  /** The run's light outside the dark (`Atmosphere`'s, the biome's blended towards its dusk): what the dark dims. */
  light: LiveLight
  hemiRef: RefObject<THREE.HemisphereLight | null>
  sunRef: RefObject<THREE.DirectionalLight | null>
  fogRef: RefObject<THREE.Fog | null>
  fog: FogModifiers
}) {
  const scene = useThree((s) => s.scene)
  const flashRef = useRef<THREE.SpotLight>(null)
  const flashAim = useMemo(() => new THREE.Object3D(), [])
  const sinceShot = useRef(Infinity)
  const flashLevel = useRef(0)
  const colours = useMemo(
    () => ({
      fog: new THREE.Color(),
      sky: new THREE.Color(),
      ground: new THREE.Color(),
      dark: Object.fromEntries(
        Object.entries(LOOKS).map(([k, l]) => [k, { fog: new THREE.Color(l.fogColor), glow: l.glow === undefined ? null : new THREE.Color(l.glow) }]),
      ) as Record<DarkLook, { fog: THREE.Color; glow: THREE.Color | null }>,
      sunlit: { fog: new THREE.Color(SUNLIT.fogColor), glow: new THREE.Color(SUNLIT.glow) },
      // This frame's dark colours, the look's eased toward the sunlit's.
      fogNow: new THREE.Color(),
      skyNow: new THREE.Color(),
      groundNow: new THREE.Color(),
    }),
    [],
  )
  const reach = Math.max(...sections.map((s) => s.flashReach))

  useEffect(() => {
    const onFire = () => {
      sinceShot.current = 0
    }
    eventBus.on('weapon:fire', onFire)
    const testApi = window.__SC_TEST__
    if (testApi) testApi.darkSection.spans = sections.map((s) => ({ from: s.from, to: s.to }))
    return () => {
      eventBus.off('weapon:fire', onFire)
      DARKNESS.value = 0
      DARKNESS.lightning = 0
      fog.dark.far = 1
      if (testApi) testApi.darkSection = { spans: [], depth: 0, flash: 0 }
    }
  }, [sections, fog])

  useFrame(({ camera }, delta) => {
    const t = rideProgress()
    const depth = darkSectionDepth(sections, t)
    const section = darkSectionAt(sections, t)
    const kind = section?.look ?? 'blacklight'
    const look = LOOKS[kind]
    const dark = colours.dark[kind]
    DARKNESS.value = depth
    const lit = DARK_LIT.value
    const dim = lerp(1, lerp(look.light, SUNLIT.light, lit), depth) * (1 + DARKNESS.lightning)
    colours.sky.setHex(light.hemiSkyColor)
    colours.ground.setHex(light.hemiGroundColor)
    colours.fog.setHex(light.horizon)
    const hemi = hemiRef.current
    if (hemi) {
      hemi.intensity = light.hemiIntensity * dim
      colours.skyNow.lerpColors(dark.glow ?? colours.sky, colours.sunlit.glow, lit)
      colours.groundNow.lerpColors(dark.glow ?? colours.ground, colours.sunlit.glow, lit)
      hemi.color.lerpColors(colours.sky, colours.skyNow, depth)
      hemi.groundColor.lerpColors(colours.ground, colours.groundNow, depth)
    }
    const sun = sunRef.current
    if (sun) {
      sun.intensity = light.sunLightIntensity * dim
      sun.color.setHex(light.sunLightColor)
    }
    // The baked sky lands on the frame after the mount (`SkyEnvironment`); before it there is nothing to dim.
    if (scene.environment) scene.environmentIntensity = lerp(atmosphere.envIntensity, lerp(look.envIntensity, SUNLIT.envIntensity, lit), depth)
    colours.fogNow.lerpColors(dark.fog, colours.sunlit.fog, lit)
    fogRef.current?.color.lerpColors(colours.fog, colours.fogNow, depth).lerp(colours.skyNow, DARKNESS.lightning / 5)
    fog.dark.far = lerp(1, lerp(look.fogFar, SUNLIT.fogFar, lit), depth)
    const flash = flashRef.current
    if (!flash) return
    flash.position.copy(camera.position)
    flashAim.position.copy(FLASH_AIM).applyQuaternion(camera.quaternion).add(camera.position)
    const step = isFeedbackHeld() ? 0 : feedbackSeconds(delta) * useGameStore.getState().timeScale
    flashLevel.current = stepFlash(flashLevel.current, sinceShot.current, step, section?.flashFade)
    sinceShot.current += step
    flash.intensity = look.flash === false ? 0 : FLASH_INTENSITY * depth * flashLevel.current
    const testApi = window.__SC_TEST__
    if (testApi) {
      testApi.darkSection.depth = depth
      testApi.darkSection.flash = flash.intensity
    }
  })

  return (
    <>
      <primitive object={flashAim} />
      <spotLight
        ref={flashRef}
        target={flashAim}
        color="#fff1d6"
        intensity={0}
        distance={reach}
        decay={0}
        angle={FLASH_CONE.angle}
        penumbra={FLASH_CONE.penumbra}
      />
    </>
  )
}
