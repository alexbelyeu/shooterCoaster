import type { BiomeType } from '@/types/level'
import type { RideVariant } from '@/types/game'
import { ATMOSPHERES, type AtmosphereConfig } from './atmosphere'

/**
 * Night Ride presets (#829): a biome's atmosphere after dark, the whole of it (sky, moon, lights, fog, grade), so a
 * night run swaps one config and every reader of the atmosphere follows: the dome, its baked env map, the lights,
 * `combineFog`'s base fog and the post grade. A biome with no entry has no Night Ride; the city and the mine, dark already, have `SUNRISE` and `DAY_SHIFT`.
 *
 * The moon is the sun slot (`sunDirection`, a small cool disc); the directional light stays strong enough, and the
 * hemisphere fill bright enough, for enemies to read against the dark sky. `lampGlow` lights the biome's own lamps (the aurora, the lava, the gym's work lights in place of its house lights, the jungle temple's torches and fireflies, the harbour's lighthouse), `enemyRimLift` brightens the enemies' edges, `enemySheen` their bodies too, `birdMoon` the feathers of the crows and skuas.
 */
export const NIGHT_ATMOSPHERES: Partial<Record<BiomeType, AtmosphereConfig>> = {
  // The fair after dark: deep blue sky, a high moon, the midway's bulbs and the wheels' cabins lit
  themePark: {
    sky: {
      zenith: 0x060a1f,
      horizon: 0x26305a,
      ground: 0x141a33,
      horizonFalloff: 0.55,
      sunColor: 0xe4ecff,
      sunSize: 0.022,
      sunGlow: 0.3,
      cloudiness: 0.3,
      cloudColor: 0x3a4570,
      cloudSpeed: 3,
      cloudStretch: 1.4,
    },
    // Where the day's sun is, so the balloons are lit on the same side the player sees them by day
    sunDirection: [0.45, 0.6, -0.65],
    sunLightColor: 0xa8bcff,
    sunLightIntensity: 0.85,
    hemiSkyColor: 0x9aa8e0,
    hemiGroundColor: 0x4a3a36,
    hemiIntensity: 1.0,
    fogNear: 300,
    fogFar: 4200,
    envIntensity: 0.3,
    // Moonlit: cool blue shadows, sodium-warm highlights from the bulbs, a heavier vignette
    grade: {
      exposure: 1.1,
      temperature: -0.08,
      tint: 0,
      shadowTint: 0x2a3c8a,
      highlightTint: 0xffc070,
      splitTone: 0.3,
      contrast: 1.08,
      saturation: 1.05,
      vibrance: 0.3,
      vignette: 0.44,
    },
    lampGlow: 1,
    enemyRimLift: 2.5,
    // The night's fog stays flat: no sunlit haze under a moon
    aerialFog: { strength: 0 },
  },
  // A cold moonlit dune sea: the moon where the day's sun sets, torches burning on the Pyramid
  desert: {
    sky: {
      zenith: 0x070b1c,
      horizon: 0x2a3352,
      ground: 0x1c2030,
      horizonFalloff: 0.6,
      sunColor: 0xe8eeff,
      sunSize: 0.026,
      sunGlow: 0.35,
      cloudiness: 0.12,
      cloudColor: 0x343c5c,
      cloudSpeed: 4,
      cloudStretch: 3,
    },
    sunDirection: [0.75, 0.3, -0.62],
    sunLightColor: 0xa4b8ec,
    sunLightIntensity: 0.85,
    hemiSkyColor: 0x8a9cd4,
    hemiGroundColor: 0x5a4632,
    hemiIntensity: 0.85,
    fogNear: 250,
    fogFar: 5000,
    envIntensity: 0.3,
    // Cold blue sand, the torches' amber in the highlights
    grade: {
      exposure: 1.1,
      temperature: -0.12,
      tint: 0,
      shadowTint: 0x24387a,
      highlightTint: 0xffb060,
      splitTone: 0.3,
      contrast: 1.08,
      saturation: 1.0,
      vibrance: 0.25,
      vignette: 0.44,
    },
    lampGlow: 1,
    enemyRimLift: 2.5,
    birdMoon: 1.45,
    aerialFog: { strength: 0 },
  },
  // Open sea under a low moon: its path on the water ahead, the jellyfish glowing from inside
  ocean: {
    sky: {
      zenith: 0x040c22,
      horizon: 0x163a52,
      ground: 0x0a2430,
      horizonFalloff: 0.5,
      sunColor: 0xeef4ff,
      sunSize: 0.026,
      sunGlow: 0.4,
      cloudiness: 0.25,
      cloudColor: 0x2a4460,
      cloudSpeed: 4,
      cloudStretch: 1.5,
    },
    // The day's sun lowered, so its glint on the water stretches into a moon path
    sunDirection: [0.2, 0.22, 0.8],
    sunLightColor: 0xb0c8ff,
    sunLightIntensity: 0.85,
    hemiSkyColor: 0x8ab4e0,
    hemiGroundColor: 0x123844,
    hemiIntensity: 0.95,
    fogNear: 250,
    fogFar: 5000,
    envIntensity: 0.35,
    grade: {
      exposure: 1.1,
      temperature: -0.1,
      tint: -0.02,
      shadowTint: 0x1a3a8a,
      highlightTint: 0xd8f0ff,
      splitTone: 0.25,
      contrast: 1.06,
      saturation: 1.1,
      vibrance: 0.35,
      vignette: 0.44,
    },
    lampGlow: 1,
    enemyRimLift: 2.5,
    aerialFog: { strength: 0 },
  },
  // Polar night: a black-blue sky with the aurora burning brighter in it, the moon low where the day's sun hangs
  arctic: {
    sky: {
      zenith: 0x050a1e,
      horizon: 0x142240,
      ground: 0x121a30,
      horizonFalloff: 0.55,
      sunColor: 0xe8f0ff,
      sunSize: 0.024,
      sunGlow: 0.3,
      cloudiness: 0.15,
      cloudColor: 0x283452,
      cloudSpeed: 3,
      cloudStretch: 2,
    },
    sunDirection: [0.6, 0.22, 0.75],
    sunLightColor: 0xa8c0ff,
    sunLightIntensity: 0.7,
    // The snow holds the moonlight: a cool fill bright enough that the ice and the enemies keep their shapes
    hemiSkyColor: 0x88a8d8,
    hemiGroundColor: 0x2a3050,
    hemiIntensity: 0.85,
    fogNear: 200,
    fogFar: 4800,
    envIntensity: 0.3,
    // Blue snow, the aurora's green in the highlights
    grade: {
      exposure: 0.95,
      temperature: -0.12,
      tint: 0,
      shadowTint: 0x1e3a7a,
      highlightTint: 0xb8ffe0,
      splitTone: 0.3,
      contrast: 1.08,
      saturation: 1.0,
      vibrance: 0.25,
      vignette: 0.44,
    },
    // The aurora (`ArcticFeatures`)
    lampGlow: 1,
    enemyRimLift: 2.5,
    birdMoon: 1.2,
    aerialFog: { strength: 0 },
  },
  // Black ash night: no red in the sky, the key light the volcano's and the fill coming up off the lava, which burns hotter
  volcanic: {
    sky: {
      zenith: 0x030203,
      // A low, deep red band, the lava's glow under the ash: the ridges and the volcano stand black against it
      horizon: 0x380200,
      ground: 0x140402,
      horizonFalloff: 1.2,
      sunColor: 0x000000,
      sunSize: 0,
      sunGlow: 0,
      cloudiness: 0.7,
      cloudColor: 0x2a0c06,
      cloudSpeed: 10,
      cloudStretch: 3,
    },
    sunDirection: [0.8, 0.3, -0.5],
    sunLightColor: 0xff6020,
    sunLightIntensity: 1.0,
    // Lit from below: the ground's half of the fill is the lava's orange, the sky's half near black
    hemiSkyColor: 0x2a1a20,
    hemiGroundColor: 0x7a2408,
    hemiIntensity: 0.75,
    fogNear: 1,
    fogFar: 5000,
    envIntensity: 0.45,
    grade: {
      exposure: 1.15,
      temperature: 0.14,
      tint: 0,
      shadowTint: 0x2a3a6a,
      highlightTint: 0xff7a2a,
      splitTone: 0.3,
      contrast: 1.1,
      saturation: 1.08,
      vibrance: 0.2,
      vignette: 0.46,
    },
    // The lava rivers (`VolcanicFeatures`)
    lampGlow: 1,
    enemyRimLift: 2.5,
    aerialFog: { strength: 0 },
  },
  // The Climbing Gym after hours, an interior with no sky to darken: moonlight through the high windows, the house
  // lights off and only the work lights' pools left (`GymFeatures`), the Flame still burning
  gym: {
    sky: {
      zenith: 0x101218,
      horizon: 0x121418,
      ground: 0x0c0b0a,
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
    sunLightColor: 0x8aa4d8,
    sunLightIntensity: 0.55,
    hemiSkyColor: 0x5a6680,
    hemiGroundColor: 0x2a2420,
    hemiIntensity: 0.75,
    fogNear: 2100,
    fogFar: 15000,
    envIntensity: 0.2,
    // Cold blue shadows, the work lights' and the fire's sodium in the highlights
    grade: {
      exposure: 0.82,
      temperature: -0.04,
      tint: 0,
      shadowTint: 0x1e3a5a,
      highlightTint: 0xffb070,
      splitTone: 0.35,
      contrast: 1.12,
      saturation: 1.0,
      vibrance: 0.35,
      vignette: 0.48,
    },
    heatShimmer: true,
    // The house lights going off (`GymFeatures`)
    lampGlow: 1,
    enemyRimLift: 2.5,
    aerialFog: { strength: 0 },
  },
  // The Jungle by night: a deep moonlit teal behind the black canopy, bright enough for its trees and black toucans to
  // stand out against (#2942), with hardly a glow round the moon, which would hold one picture all along the lift; stars
  // where the canopy opens, fireflies along the ride and torches on the temple's tiers (`biomes/jungle/`)
  jungle: {
    sky: {
      zenith: 0x194858,
      horizon: 0x4a7478,
      ground: 0x16281f,
      horizonFalloff: 0.5,
      sunColor: 0xe6f0ff,
      sunSize: 0.024,
      sunGlow: 0.05,
      cloudiness: 0.3,
      cloudColor: 0x4f7a80,
      cloudSpeed: 3,
      cloudStretch: 1.4,
      stars: 0.7,
    },
    // Where the day's sun is, so the temple and the falls are lit on the side the player sees them by day
    sunDirection: [0.5, 0.5, -0.7],
    sunLightColor: 0xa4c0f0,
    sunLightIntensity: 0.75,
    hemiSkyColor: 0x9cc0dc,
    hemiGroundColor: 0x4a6a4e,
    hemiIntensity: 1.15,
    fogNear: 300,
    fogFar: 3600,
    envIntensity: 0.12,
    // Blue-green shadows, the torches' and the fireflies' warm light in the highlights
    grade: {
      exposure: 1.08,
      temperature: -0.08,
      tint: -0.02,
      shadowTint: 0x1a4a5a,
      highlightTint: 0xffc070,
      splitTone: 0.3,
      contrast: 1.02,
      saturation: 1.05,
      vibrance: 0.3,
      vignette: 0.2,
    },
    // The temple's torches and the fireflies (`JungleFeatures`)
    lampGlow: 1,
    enemyRimLift: 3.5,
    enemySheen: 0.5,
    aerialFog: { strength: 0 },
    // The dark closes in as the Temple Guardian wakes (`guardianDusk`), so his pale stone and glyphs are the picture
    dusk: {
      sky: { zenith: 0x040c14, horizon: 0x1a3036, ground: 0x0e1a16, sunColor: 0xe6f0ff, sunGlow: 0.3, cloudColor: 0x24363c },
      sunDirection: [0.5, 0.5, -0.7],
      sunLightColor: 0xa4c0f0,
      sunLightIntensity: 0.8,
      hemiSkyColor: 0x8aa8c8,
      hemiGroundColor: 0x2a3a26,
      hemiIntensity: 0.9,
      envIntensity: 0.3,
    },
  },
  // Sky Harbour under the stars: a low moon ahead of the lift where the dawn sun rises, its light silver on the cloud sea
  // far below (`biomes/sky/cloudSea.ts`), the lighthouse burning on Harbour Island. Moonlit cloud crosses the sky, which
  // turns with the ride; a glow round the moon would hold one picture (#2947)
  sky: {
    sky: {
      zenith: 0x141f4c,
      horizon: 0x505f98,
      ground: 0x1a2240,
      horizonFalloff: 0.42,
      sunColor: 0xf0f4ff,
      sunSize: 0.032,
      sunGlow: 0.05,
      cloudiness: 0.45,
      cloudColor: 0x6474ac,
      cloudSpeed: 3,
      cloudStretch: 1.8,
      stars: 1,
    },
    sunDirection: [0.62, 0.22, -0.75],
    sunLightColor: 0xb0c4ff,
    sunLightIntensity: 0.85,
    hemiSkyColor: 0x8a9ce0,
    hemiGroundColor: 0x4a5684,
    hemiIntensity: 0.95,
    fogNear: 500,
    fogFar: 4200,
    envIntensity: 0.35,
    // Cold blue shadows, the moon's silver and the lighthouse's amber in the highlights
    grade: {
      exposure: 1.1,
      temperature: -0.1,
      tint: 0,
      shadowTint: 0x24388a,
      highlightTint: 0xffd8a0,
      splitTone: 0.25,
      contrast: 1.06,
      saturation: 1.05,
      vibrance: 0.3,
      vignette: 0.2,
    },
    // The lighthouse's lamp and the cloud sea by moonlight (`SkyFeatures`)
    lampGlow: 1,
    enemyRimLift: 2.5,
    aerialFog: { strength: 0 },
  },
}

/**
 * The Metropolis at sunrise (#2769): the sun just up at the end of the avenues, gold on what it reaches and pink in the
 * haze, the canyons between still blue with the towers' long shadows (`biomes/city/sunShade.ts`).
 */
export const SUNRISE: AtmosphereConfig = {
  sky: {
    zenith: 0x5a90c4,
    horizon: 0xffb684,
    ground: 0x9a7a68,
    horizonFalloff: 0.5,
    sunColor: 0xffd080,
    sunSize: 0.045,
    sunGlow: 1,
    cloudiness: 0.45,
    cloudColor: 0xff9a94,
    cloudSpeed: 3,
    cloudStretch: 2.4,
  },
  // Up the street the station launches down, a little off its line so the shadows reach into it
  sunDirection: [1, 0.24, -0.04],
  sunLightColor: 0xffa648,
  sunLightIntensity: 4.5,
  hemiSkyColor: 0xa4bcd8,
  hemiGroundColor: 0xa07458,
  hemiIntensity: 0.9,
  fogNear: 300,
  fogFar: 4600,
  envIntensity: 0.55,
  grade: {
    exposure: 0.95,
    temperature: 0.06,
    tint: 0.02,
    shadowTint: 0x3a5a88,
    highlightTint: 0xffc070,
    splitTone: 0.22,
    contrast: 1.1,
    saturation: 1.08,
    vibrance: 0.25,
    vignette: 0.32,
  },
  // Half the windows off, the signs turned down
  lampGlow: 0.5,
  sunlit: true,
  enemyRimLift: 1.6,
  // Grid Down: the substation's smoke goes over the sun with the power, and the city is back in the last of the night
  dusk: {
    sky: { zenith: 0x141a38, horizon: 0x4a2c3c, sunColor: 0xff6a4a, sunGlow: 0.25, cloudColor: 0x2c2440 },
    sunDirection: [1, 0.24, -0.04],
    sunLightColor: 0xd0708a,
    sunLightIntensity: 0.35,
    hemiSkyColor: 0x5a64a8,
    hemiGroundColor: 0x3a2a40,
    hemiIntensity: 0.4,
    // The bake is the bright sky's
    envIntensity: 0.12,
    turnsFog: true,
  },
}

/** The Haunted Mine with the power on (#2769): every lamp lit (`biomes/mine/Features.tsx`), warm from the timber to the far wall. */
export const DAY_SHIFT: AtmosphereConfig = {
  ...ATMOSPHERES.mine,
  sky: { ...ATMOSPHERES.mine.sky, zenith: 0x4a2f1c, horizon: 0xc98a48, ground: 0x2a1a10 },
  sunLightColor: 0xfff0d8,
  sunLightIntensity: 2.2,
  hemiSkyColor: 0xfff0dc,
  hemiGroundColor: 0x8a7460,
  hemiIntensity: 1.9,
  // The work lamps and the turned-up lanterns
  lampGlow: 1,
  enemyRimLift: 2,
}

/** A level's other ride, what all its stars win: its light, what it is called and which way it turns the light. */
export interface TurnedRide {
  name: string
  atmosphere: AtmosphereConfig
  /** The card's line, where the level's own would be untrue. */
  line?: string
  /** What it turns the usual ride's picture into. */
  to: 'night' | 'day'
}

/** The worlds dark already, whose turned-over ride brings the lights up (#2769). */
const LIT_RIDES: Partial<Record<BiomeType, TurnedRide>> = {
  city: { name: 'Sunrise Ride', atmosphere: SUNRISE, to: 'day' },
  mine: { name: 'Day Shift', atmosphere: DAY_SHIFT, to: 'day', line: "The power's on. See how big the place is" },
}

/** `biome`'s turned-over ride: a Night Ride, or in a world that is dark already the lights coming up (#2769). */
export function turnedRide(biome: BiomeType): TurnedRide | undefined {
  const night = NIGHT_ATMOSPHERES[biome]
  return LIT_RIDES[biome] ?? (night && { name: 'Night Ride', atmosphere: night, to: 'night' })
}

/** Whether a run of `biome` is in the dark of a Night Ride: a turned-over ride where the lights come up is not. */
export const afterDark = (biome: BiomeType | undefined, variant: RideVariant): boolean =>
  variant === 'night' && biome !== undefined && turnedRide(biome)?.to === 'night'

/** The atmosphere a run of `biome` draws: its turned-over ride's on one that has it, else the biome's own. */
export function atmosphereFor(biome: BiomeType, variant: RideVariant): AtmosphereConfig {
  return (variant === 'night' && turnedRide(biome)?.atmosphere) || ATMOSPHERES[biome]
}
