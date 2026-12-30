import type { BiomeType } from '@/types/level'
import type { GradeConfig } from '@/canvas/post/colourGrade'
import type { AerialFogConfig } from './shared/aerialFog'

/**
 * Per-biome atmosphere: sky dome gradient, sun, ambient (hemisphere) light,
 * fog distances and the post colour grade (`ColourGradeEffect`: exposure, white
 * balance, split tone, contrast, saturation, vignette).
 *
 * Single source of truth: the scene fog colour is `sky.horizon`, so distant
 * terrain melts into the bottom of the dome with no seam. The directional
 * light and the sun disc on the dome share `sunDirection`.
 *
 * Colours are sRGB hex (THREE.Color converts them to linear working space).
 * Every new biome must define an entry here (DECISIONS.md 2026-10-19
 * "Procedural sky domes replace drei Sky").
 */
export interface SkyConfig {
  /** Colour straight up */
  zenith: number
  /** Colour at the horizon line — also the fog colour */
  horizon: number
  /** Colour below the horizon (only visible past the terrain edge) */
  ground: number
  /** How quickly the horizon colour gives way to the zenith (higher = thinner horizon band) */
  horizonFalloff: number
  /** Sun disc + glow colour */
  sunColor: number
  /** Angular radius of the sun disc in radians (0 = no disc) */
  sunSize: number
  /** Strength of the halo around the sun (0 = none) */
  sunGlow: number
  /** 0 = clear sky, 1 = overcast. Low-frequency fbm clouds / ash bands */
  cloudiness: number
  /** Cloud tint */
  cloudColor: number
  /** Cloud scroll speed (dome units per second) */
  cloudSpeed: number
  /** Stretch clouds along X (>1 = streaky bands, e.g. volcanic ash) */
  cloudStretch: number
  /** A starfield's brightness (0 or absent = none), under the clouds and fading into the horizon; never in the baked env map */
  stars?: number
}

export interface AtmosphereConfig {
  sky: SkyConfig
  /** The world's own shell hides all of the sky, so its dome is not drawn; the sky still lights the world. */
  enclosed?: true
  /** Unit-ish direction *towards* the sun (normalised at use) */
  sunDirection: [number, number, number]
  /** Directional light colour / intensity (tints highlights) */
  sunLightColor: number
  sunLightIntensity: number
  /** Hemisphere light replaces the flat ambient light */
  hemiSkyColor: number
  hemiGroundColor: number
  hemiIntensity: number
  fogNear: number
  fogFar: number
  /** scene.environmentIntensity of the baked sky env map (Standard/Physical materials only) */
  envIntensity: number
  /** Colour grade applied before ACES tone mapping (includes exposure) */
  grade: GradeConfig
  /** Puts the composer's `HeatShimmerEffect` in for this biome: it has a fire that aims it (the gym's Flame, #627). */
  heatShimmer?: boolean
  /** How hard the biome's own lamps burn (bulbs, lit cabins), 0 or absent by day: a night preset sets it (#829). */
  lampGlow?: number
  /** The city's materials draw it by the sun, not by its own lamps (level 7's Sunrise Ride, #2769). */
  sunlit?: true
  /** Scales every enemy's rim light but the balloons' (`setRimLift`), 1 or absent by day: a night preset lifts it so enemies read (#829). */
  enemyRimLift?: number
  /** Lays each enemy's rim colour over its whole body (`setRimLift`), 0 or absent for none: a night whose enemies are black themselves sets it (#2942). */
  enemySheen?: number
  /** Moonlight on the feathers of the crows and skuas (`BIRD_MOON`), 0 or absent for none: dark birds on a dark sky (#3074). */
  birdMoon?: number
  /** The fog's tint towards and away from the sun (`shared/aerialFog.ts`, #836); absent derives it from the sky. */
  aerialFog?: AerialFogConfig
  /** The light an event leaves the run in (`shared/dusk.ts` `DUSK`): level 2's haboob's dusk (#1363); absent, nothing changes it. */
  dusk?: DuskLook
}

/** What a lasting light change (`AtmosphereConfig.dusk`) blends: the sky's colours and sun, and the lights. */
export interface DuskLook {
  sky: Pick<SkyConfig, 'zenith' | 'horizon' | 'sunColor' | 'sunGlow' | 'cloudColor'> & Partial<Pick<SkyConfig, 'ground'>>
  sunDirection: [number, number, number]
  sunLightColor: number
  sunLightIntensity: number
  hemiSkyColor: number
  hemiGroundColor: number
  hemiIntensity: number
  /** The baked sky's strength (`AtmosphereConfig.envIntensity`), which is not baked again; absent, the biome's stays. */
  envIntensity?: number
  /** Lightning's colour in the clouds as the dusk comes in (`shared/ashStorm.hot.ts`, #2620); absent, no storm. */
  storm?: number
  /** Turns the fog's tint too, to this light's own sun (#2622); absent, the biome's stays. */
  turnsFog?: true
}

export const ATMOSPHERES: Record<BiomeType, AtmosphereConfig> = {
  // Bright blue sky, soft clouds, warm sun
  themePark: {
    sky: {
      zenith: 0x2a68d0,
      horizon: 0xb4d4ee,
      ground: 0x8fb0c8,
      horizonFalloff: 0.45,
      sunColor: 0xfff2d8,
      sunSize: 0.035,
      sunGlow: 0.55,
      cloudiness: 0.45,
      cloudColor: 0xffffff,
      cloudSpeed: 4,
      cloudStretch: 1,
    },
    sunDirection: [0.45, 0.6, -0.65],
    sunLightColor: 0xffe4bc,
    sunLightIntensity: 1.3,
    hemiSkyColor: 0xd6e8ff,
    hemiGroundColor: 0x55603a,
    hemiIntensity: 1.0,
    fogNear: 400,
    fogFar: 5200,
    envIntensity: 0.5,
    // Sunny and punchy: a touch warm, crisp contrast, lively colour
    grade: {
      exposure: 1.0,
      temperature: 0.08,
      tint: 0,
      shadowTint: 0x4a78c8,
      highlightTint: 0xffd49a,
      splitTone: 0.2,
      contrast: 1.06,
      saturation: 1.05,
      vibrance: 0.25,
      vignette: 0.32,
    },
  },
  // Golden hour, not a haze (#2103): a clear blue zenith over a warm pale horizon, a bright sun high enough
  // to light the dune and mesa faces it meets, cool blue fill in the shade, so sand reads pale where lit and
  // crows and the scorpion stand dark against it.
  desert: {
    sky: {
      zenith: 0x3c74c0,
      horizon: 0xf0c48e,
      ground: 0xd6ae7c,
      horizonFalloff: 0.5,
      sunColor: 0xfff0c8,
      sunSize: 0.045,
      sunGlow: 0.75,
      cloudiness: 0.15,
      cloudColor: 0xfff0dc,
      cloudSpeed: 6,
      cloudStretch: 3,
    },
    sunDirection: [0.75, 0.6, -0.62],
    sunLightColor: 0xffdcae,
    sunLightIntensity: 1.8,
    hemiSkyColor: 0x94b0d8,
    hemiGroundColor: 0x664428,
    hemiIntensity: 0.85,
    fogNear: 300,
    fogFar: 6000,
    envIntensity: 0.4,
    // Sun-baked: warm balance, teal in the shade, bleached highlights, enough contrast for a lit and a dark side
    grade: {
      exposure: 1.0,
      temperature: 0.12,
      tint: 0.02,
      shadowTint: 0x2e6c9a,
      highlightTint: 0xffc47a,
      splitTone: 0.3,
      contrast: 1.12,
      saturation: 1.0,
      vibrance: 0.15,
      vignette: 0.32,
    },
    // The haboob's dusk (#1363): the sun low and red through the dust it leaves, the horizon ochre, but the sky
    // overhead still a deep blue and the sand lit from the side, never one brown haze (#2103).
    dusk: {
      sky: { zenith: 0x34558a, horizon: 0xe49a58, sunColor: 0xff6a34, sunGlow: 1.2, cloudColor: 0xe0a070 },
      sunDirection: [0.75, 0.3, -0.62],
      sunLightColor: 0xffa868,
      sunLightIntensity: 1.6,
      hemiSkyColor: 0x8c9cc0,
      hemiGroundColor: 0x5e3a24,
      hemiIntensity: 0.7,
    },
  },
  // Deep blue zenith to teal horizon
  ocean: {
    sky: {
      zenith: 0x0a3478,
      horizon: 0x48a8b4,
      ground: 0x1d5a66,
      horizonFalloff: 0.5,
      sunColor: 0xfff6e2,
      sunSize: 0.03,
      sunGlow: 0.6,
      cloudiness: 0.3,
      cloudColor: 0xe8f4ff,
      cloudSpeed: 5,
      cloudStretch: 1.5,
    },
    sunDirection: [0.2, 0.55, 0.8],
    sunLightColor: 0xfff2dc,
    sunLightIntensity: 1.1,
    hemiSkyColor: 0xbfe6ff,
    hemiGroundColor: 0x1e4a50,
    hemiIntensity: 0.95,
    fogNear: 200,
    fogFar: 5800,
    envIntensity: 0.5,
    // Cool and clear: blue-green balance, deep blue shadows, rich water colour
    grade: {
      exposure: 1.0,
      temperature: -0.1,
      tint: -0.04,
      shadowTint: 0x1e4ea8,
      highlightTint: 0xfff0d0,
      splitTone: 0.25,
      contrast: 1.04,
      saturation: 1.08,
      vibrance: 0.3,
      vignette: 0.3,
    },
  },
  // Pale cold blue, violet horizon, low weak sun
  arctic: {
    sky: {
      zenith: 0x34508e, // dark enough for the additive aurora to read
      horizon: 0xb2a6d6,
      ground: 0x8a88b8,
      horizonFalloff: 0.55,
      sunColor: 0xfff0f4,
      sunSize: 0.03,
      sunGlow: 0.4,
      cloudiness: 0.25,
      cloudColor: 0xdfe4f6,
      cloudSpeed: 3,
      cloudStretch: 2,
    },
    sunDirection: [0.6, 0.22, 0.75],
    sunLightColor: 0xfff0e8,
    sunLightIntensity: 0.8,
    hemiSkyColor: 0xc4d2f0,
    hemiGroundColor: 0x4c4a78,
    hemiIntensity: 0.9,
    fogNear: 100,
    fogFar: 5500,
    envIntensity: 0.45,
    // Cold and pale: blue balance, violet shadows, gentle contrast, muted colour
    grade: {
      exposure: 0.85,
      temperature: -0.2,
      tint: 0.04,
      shadowTint: 0x5a4ab8,
      highlightTint: 0xe6f0ff,
      splitTone: 0.3,
      contrast: 0.97,
      saturation: 0.9,
      vibrance: 0.1,
      vignette: 0.3,
    },
  },
  // Dark ash sky with deep red underglow; no visible sun — the volcano dominates
  volcanic: {
    sky: {
      zenith: 0x0a0809,
      horizon: 0x4a1006,
      ground: 0x240804,
      horizonFalloff: 1.6,
      sunColor: 0x000000,
      sunSize: 0,
      sunGlow: 0,
      cloudiness: 0.65,
      cloudColor: 0x2a1612,
      cloudSpeed: 10,
      cloudStretch: 3,
    },
    // Key light comes from the volcano (≈ [2400, h, -1500]) as a lava-orange glow
    sunDirection: [0.8, 0.3, -0.5],
    sunLightColor: 0xff7a3a,
    sunLightIntensity: 1.3,
    hemiSkyColor: 0x6a3428,
    hemiGroundColor: 0x3a0e04,
    hemiIntensity: 0.9,
    fogNear: 1,
    fogFar: 6000,
    // The ash sky is near-black: reflections only pick up the red horizon
    envIntensity: 0.6,
    // Hellish: warm balance, ember highlights over cooler ash shadows. The scene sits
    // mostly below mid grey, so exposure is lifted and contrast kept low to keep the terrain readable
    grade: {
      exposure: 1.15,
      temperature: 0.12,
      tint: 0,
      shadowTint: 0x3a5a7a,
      highlightTint: 0xff8a3a,
      splitTone: 0.2,
      contrast: 1.04,
      saturation: 1.05,
      vibrance: 0.15,
      vignette: 0.36,
    },
    // No sun glow in the ash sky, but the haze still burns orange towards the volcano's key light
    aerialFog: { strength: 0.6 },
    // The ash storm (#2620), rolled in by the Overflow as the ride leaves the volcano (`stormIn`): a cold violet sky, lit by its
    // own lightning, over the red the lava lights. The skyline stays lighter than the far ridges and the Magma Titan (#2098).
    dusk: {
      sky: { zenith: 0x1e1632, horizon: 0x6e5a9a, sunColor: 0x000000, sunGlow: 0, cloudColor: 0x40346a },
      sunDirection: [0.8, 0.3, -0.5],
      sunLightColor: 0xff7a3a,
      sunLightIntensity: 1.5,
      hemiSkyColor: 0x64507c,
      storm: 0xa49cf4,
      hemiGroundColor: 0x8a2a0a,
      hemiIntensity: 1.1,
    },
  },
  // Climbing Gym (#517), an interior: the dome is never seen (the hall's ceiling covers it) but bakes the walls'
  // reflections. Bushwick-dim since #593: the "sun" is cool daylight slanting in from the high windows, the hemisphere
  // a dim cool-over-warm-dark fill, and the strip lights' warm pools come from the grime shader; fog is the hall's
  // dusty brown-grey air, so the far wall settles back without vanishing.
  gym: {
    sky: {
      zenith: 0x4a4d52,
      horizon: 0x4a4844,
      ground: 0x2a2826,
      horizonFalloff: 0.6,
      sunColor: 0xffffff,
      sunSize: 0,
      sunGlow: 0,
      cloudiness: 0,
      cloudColor: 0xffffff,
      cloudSpeed: 0,
      cloudStretch: 1,
    },
    sunDirection: [0.3, 1, 0.45],
    // Low and moody (#593), a step brighter since #666 so walls, holds and enemies read on a phone: cool daylight
    // slanting in from the high windows, a dim warm-floored fill; the strip-light fixtures' warm pools come from
    // the hall's grime shader (`biomes/gym/grimeShader.ts`).
    sunLightColor: 0xbcd2ee,
    sunLightIntensity: 1.1,
    hemiSkyColor: 0x8d9aac,
    hemiGroundColor: 0x4a3e33,
    hemiIntensity: 1.05,
    // The hall's haze at its size (GYM_SCALE 48, #761): a dusty brown-grey that swallows the far end a little.
    fogNear: 2100,
    fogFar: 16500,
    envIntensity: 0.28,
    // Gritty: teal shadows, sodium-warm highlights, more contrast, a heavy vignette; holds still vivid
    grade: {
      exposure: 1.1,
      temperature: 0.05,
      tint: 0,
      shadowTint: 0x2f5560,
      highlightTint: 0xffc890,
      splitTone: 0.3,
      contrast: 1.15,
      saturation: 1.0,
      vibrance: 0.35,
      vignette: 0.42,
    },
    heatShimmer: true,
  },
  // Neon Metropolis (#323): a city at night. Deep indigo overhead, a faint warm sodium haze at the horizon (the
  // fog), a few stars and no sun disc; a cool moonlit key, a low violet fill. The towers' windows and the neon
  // signs carry the light (`biomes/city/`); the grade splits cool shadows from magenta / cyan highlights.
  city: {
    sky: {
      zenith: 0x05061a,
      horizon: 0x3a2a48,
      ground: 0x120c1c,
      horizonFalloff: 0.7,
      sunColor: 0xc8d4ff,
      sunSize: 0,
      sunGlow: 0,
      cloudiness: 0.25,
      cloudColor: 0x2a1e3e,
      cloudSpeed: 3,
      cloudStretch: 2,
    },
    sunDirection: [-0.35, 0.65, -0.6],
    sunLightColor: 0x9ab0ff,
    sunLightIntensity: 0.8,
    hemiSkyColor: 0x7a7ad0,
    hemiGroundColor: 0x40284a,
    hemiIntensity: 0.95,
    fogNear: 300,
    fogFar: 4600,
    // The wet street and glossy towers pick the haze and the signs' colour out of the baked sky
    envIntensity: 0.7,
    grade: {
      exposure: 1.12,
      temperature: -0.06,
      tint: 0.04,
      shadowTint: 0x2a3a9a,
      highlightTint: 0xff5ac8,
      splitTone: 0.32,
      contrast: 1.1,
      saturation: 1.12,
      vibrance: 0.35,
      vignette: 0.44,
    },
    lampGlow: 1,
    enemyRimLift: 2.5,
    aerialFog: { strength: 0 },
    // Grid Down's blackout (#1406, `biomes/city/GridDown.tsx`): the city's glow gone off the clouds and the haze, only
    // the moon's cold light left, in the sky too: the dark towers and the Helicopter stand against it, not in a void (#2945).
    dusk: {
      sky: { zenith: 0x232e4c, horizon: 0x2e3c5a, sunColor: 0xc8d4ff, sunGlow: 0.7, cloudColor: 0x4e5e80 },
      // High over the last climb: the Helicopter fights beside the moon there
      sunDirection: [-0.18, 1.04, 0.06],
      sunLightColor: 0x8094d8,
      sunLightIntensity: 0.6,
      hemiSkyColor: 0x4a4a90,
      hemiGroundColor: 0x1c1224,
      hemiIntensity: 0.6,
    },
  },
  // Jungle Ruins (#870): a humid morning, the sun hazy gold over steaming hills. The pale green-white horizon is the
  // fog, close enough that the temple on its terrace stands half-veiled, a silhouette in the haze; teal in the
  // shadows, gold in the light.
  jungle: {
    sky: {
      zenith: 0x6f9fa2,
      horizon: 0xf0e8c2,
      ground: 0x7c9270,
      horizonFalloff: 0.55,
      sunColor: 0xfff0c4,
      sunSize: 0.03,
      sunGlow: 0.95,
      cloudiness: 0.55,
      cloudColor: 0xfff6dc,
      cloudSpeed: 3,
      cloudStretch: 1.4,
    },
    sunDirection: [0.5, 0.5, -0.7],
    sunLightColor: 0xffe9b8,
    sunLightIntensity: 1.9,
    hemiSkyColor: 0xeee9cc,
    hemiGroundColor: 0x6b7f45,
    hemiIntensity: 2,
    fogNear: 250,
    fogFar: 3900,
    envIntensity: 0.45,
    grade: {
      exposure: 1.02,
      temperature: 0.04,
      tint: -0.03,
      shadowTint: 0x2f6a5a,
      highlightTint: 0xffdf9a,
      splitTone: 0.2,
      contrast: 1,
      saturation: 1.08,
      vibrance: 0.25,
      vignette: 0.24,
    },
    // The Temple Guardian's waking (#2621, `guardianDusk`): the sun low but out of the finale's frame, where its disc
    // would outshine his glyphs, and no red, which is level 2's dusk. Deep, so his pale stone is the picture (#2857).
    dusk: {
      sky: { zenith: 0x1a2a26, horizon: 0x8f5a1e, sunColor: 0xffb040, sunGlow: 0.3, cloudColor: 0x74481c },
      sunDirection: [-0.4, 0.3, -0.85],
      sunLightColor: 0xffb45a,
      sunLightIntensity: 1.3,
      hemiSkyColor: 0xa89468,
      hemiGroundColor: 0x33452c,
      hemiIntensity: 1.4,
    },
  },
  // Sky Harbour (#1172): dawn over a sea of cloud. A low warm sun ahead of the lift, a deep blue-violet zenith down to a
  // peach horizon that is the fog and the far cloud sea (biomes/sky/config.ts CLOUD.far), soft lavender in the shade.
  sky: {
    sky: {
      zenith: 0x3e5aa6,
      horizon: 0xf3c9b4,
      ground: 0xe8c4b8,
      horizonFalloff: 0.38,
      sunColor: 0xffe2b0,
      sunSize: 0.045,
      sunGlow: 1.1,
      cloudiness: 0.35,
      cloudColor: 0xffd9c4,
      cloudSpeed: 3,
      cloudStretch: 1.8,
    },
    sunDirection: [0.62, 0.22, -0.75],
    sunLightColor: 0xffd2a0,
    sunLightIntensity: 1.45,
    hemiSkyColor: 0xc9d2ff,
    hemiGroundColor: 0xf0c0a8,
    hemiIntensity: 1.05,
    fogNear: 500,
    fogFar: 4200,
    envIntensity: 0.5,
    grade: {
      exposure: 1.02,
      temperature: 0.08,
      tint: 0.02,
      shadowTint: 0x5a62b8,
      highlightTint: 0xffc89a,
      splitTone: 0.22,
      contrast: 1.05,
      saturation: 1.08,
      vibrance: 0.22,
      vignette: 0.28,
    },
    // The sun breaks out low behind the Kite Fortress (#2622, `biomes/sky/cloudParting.ts` `sunBreak`): gold on the skyline,
    // the deep blue back overhead, both darker than his white checks.
    dusk: {
      sky: { zenith: 0x0a3494, horizon: 0xb4683a, ground: 0xb4683a, sunColor: 0xffb050, sunGlow: 0.8, cloudColor: 0x42509c },
      sunDirection: [0.9, 0.17, -0.4],
      sunLightColor: 0xffc880,
      sunLightIntensity: 1.5,
      hemiSkyColor: 0xc9d2ff,
      hemiGroundColor: 0xf0b888,
      hemiIntensity: 1.05,
      turnsFog: true,
    },
  },
  // The Haunted Mine (#1184): a dark cave lit by what is in it, never by raising the frame's exposure (VISION "Readable in
  // the dark"): the crystal cavern's cold cyan as the key from the north-east, a violet-and-ember fill, the lanterns'
  // warm glow in the rock (`biomes/mine/caveShell.ts`), a smoky fog that swallows the far walls.
  mine: {
    enclosed: true,
    sky: {
      zenith: 0x08070d,
      horizon: 0x1e1626,
      ground: 0x0a080c,
      horizonFalloff: 0.6,
      sunColor: 0xffffff,
      sunSize: 0,
      sunGlow: 0,
      cloudiness: 0,
      cloudColor: 0xffffff,
      cloudSpeed: 0,
      cloudStretch: 1,
    },
    sunDirection: [0.5, 0.7, -0.5],
    sunLightColor: 0x8adcff,
    sunLightIntensity: 1.5,
    hemiSkyColor: 0x9a88c4,
    hemiGroundColor: 0x7a4c2c,
    hemiIntensity: 1.5,
    fogNear: 1200,
    fogFar: 7000,
    envIntensity: 0.3,
    grade: {
      exposure: 1.1,
      temperature: 0.02,
      tint: 0,
      shadowTint: 0x2a3a6a,
      highlightTint: 0xffc890,
      splitTone: 0.2,
      contrast: 1.12,
      saturation: 1.1,
      vibrance: 0.3,
      vignette: 0.35,
    },
    // Bats are dark on dark: their rims burn brighter here
    enemyRimLift: 1.4,
  },
}
