import type { BiomeDefinition } from '@/levels/environments/shared/types'
import { PARTICLE_PRESETS } from '@/levels/environments/shared/particlePresets'
import { CAVE_BOUNDS } from './caveShell'
import { COLOR_RAMP, FLOOR_Y, SPIRE, hallFloor } from './config'
import Features from './Features'
import { floorMaterial } from './mineMaterials'
import { DRIFT_ROOST, shiftBell } from './mineLayout'
import { shiftGhosts, shiftLanterns } from './ghostShift'

/** Haunted Mine (#1184): an interior cave hall; its lake is its own still, misty mirror (`Features.tsx`, #1340), not the Ocean's water. */
export const mine: BiomeDefinition = {
  colorRamp: COLOR_RAMP,
  createTerrainMaterial: floorMaterial,
  trees: null,
  Features,
  particles: PARTICLE_PRESETS.mineDust,
  floor: hallFloor,
  bounds: CAVE_BOUNDS,
  roost: DRIFT_ROOST,
  breakOut: (_, track) => shiftGhosts(shiftLanterns(track, shiftBell(track))),
  hero: { x: SPIRE.x, z: SPIRE.z, ground: FLOOR_Y, focus: SPIRE.height * 0.55, orbitRadius: 520, orbitHeight: 240 },
}
