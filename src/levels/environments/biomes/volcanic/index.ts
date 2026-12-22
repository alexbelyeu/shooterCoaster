import type { BiomeDefinition } from '../../shared/types'
import { PARTICLE_PRESETS } from '../../shared/particlePresets'
import { COLOR_RAMP, TREES } from './config'
import Decorations from './Decorations'
import Features from './Features'
import { createLavaGlowSampler } from './lavaGlow'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'
import { levelTime } from '@/store/useGameStore'
import { overflowFloor } from './overflow'
import { createCalderaTerrainMaterial } from './lakeLight'

const TERRAIN_GLOW = { color: 0xff4a10, intensity: 0.45, sample: createLavaGlowSampler() }

export const volcanic: BiomeDefinition = {
  colorRamp: COLOR_RAMP,
  terrainGlow: TERRAIN_GLOW,
  // The lava's glow beside its rivers, and the Overflow's lake lighting the rock round it (#2098).
  createTerrainMaterial: () => createCalderaTerrainMaterial(TERRAIN_GLOW),
  trees: TREES,
  Decorations,
  Features,
  particles: PARTICLE_PRESETS.volcanicAsh,
  // Wading the lava once it overflows (#1386), on level time.
  standOn: (ground, { overflow }) => (overflow ? (x, z) => overflowFloor(ground(x, z), levelTime()) : undefined),
  keepOff: () => [{ x: VOLCANO_SITE.x, z: VOLCANO_SITE.z, r: VOLCANO.baseRadius }],
  hero: { x: VOLCANO_SITE.x, z: VOLCANO_SITE.z, focus: VOLCANO.height * 0.45, orbitRadius: 2300, orbitHeight: 1000 },
}
