import type { BiomeDefinition } from '@/levels/environments/shared/types'
import { PARTICLE_PRESETS } from '@/levels/environments/shared/particlePresets'
import { COLOR_RAMP, FLOOR_Y, HALL_BOUNDS, SPIRE, hallFloor } from './config'
import Features from './Features'

/**
 * Haunted Mine (level10, #1184): an interior world, one great cave hall. Rough rock all round, timber sets down the shaft
 * and the drift, lanterns, the underground lake (the Ocean's water, still and dark: `environment.hasWater`) and the
 * crystal cavern round its spire, the hero the intro's tour and the results orbit frame.
 */
export const mine: BiomeDefinition = {
  colorRamp: COLOR_RAMP,
  trees: null,
  Features,
  particles: PARTICLE_PRESETS.mineDust,
  floor: hallFloor,
  bounds: HALL_BOUNDS,
  hero: { x: SPIRE.x, z: SPIRE.z, ground: FLOOR_Y, focus: SPIRE.height * 0.55, orbitRadius: 520, orbitHeight: 240 },
}
