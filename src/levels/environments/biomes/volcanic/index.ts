import type { BiomeDefinition } from '../../shared/types'
import { PARTICLE_PRESETS } from '../../shared/particlePresets'
import { COLOR_RAMP, TREES } from './config'
import Decorations from './Decorations'
import Features from './Features'
import { createLavaGlowSampler } from './lavaGlow'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'
import { gameTime } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { overflowFloor } from './overflow'

export const volcanic: BiomeDefinition = {
  colorRamp: COLOR_RAMP,
  terrainGlow: { color: 0xff4a10, intensity: 0.45, sample: createLavaGlowSampler() },
  trees: TREES,
  Decorations,
  Features,
  particles: PARTICLE_PRESETS.volcanicAsh,
  // Wading the lava once it overflows (#1386), on level time.
  standOn: (ground) => (x, z) => overflowFloor(ground(x, z), gameTime() + useGameStore.getState().runStartAt),
  keepOff: () => [{ x: VOLCANO_SITE.x, z: VOLCANO_SITE.z, r: VOLCANO.baseRadius }],
  hero: { x: VOLCANO_SITE.x, z: VOLCANO_SITE.z, focus: VOLCANO.height * 0.45, orbitRadius: 2300, orbitHeight: 1000 },
}
