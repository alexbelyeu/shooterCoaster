import { MeshPhongMaterial } from 'three'
import type { BiomeDefinition } from '../../shared/types'
import { PARTICLE_PRESETS } from '../../shared/particlePresets'
import { COLOR_RAMP, FORTRESS_SITE, TREES } from './config'
import Decorations from './Decorations'
import Features from './Features'
import { levelTime } from '@/store/useGameStore'
import { snow } from './snow'
import { shelfFloor } from './shelfBreak.hot'
import { arcticBreakOut } from './iceCaveThaw'

export const arctic: BiomeDefinition = {
  colorRamp: COLOR_RAMP,
  createTerrainMaterial: () => snow(new MeshPhongMaterial({ vertexColors: true, flatShading: true })),
  trees: TREES,
  Decorations,
  Features,
  particles: PARTICLE_PRESETS.arcticSnow,
  // The Ice Fortress: its side towers stand 55 out, 10 wide at the base.
  keepOff: () => [{ x: FORTRESS_SITE.x, z: FORTRESS_SITE.z, r: 80 }],
  // In the sea among the floes once the shelf breaks (#1384, #1566), on level time.
  standOn: (ground, { shelfBreak }) => (shelfBreak ? (x, z) => shelfFloor(ground(x, z), x, z, levelTime()) : undefined),
  // The Thaw's snowmen, frozen in the ice cave's walls (#1382).
  breakOut: arcticBreakOut,
  hero: { x: FORTRESS_SITE.x, z: FORTRESS_SITE.z, focus: 50, orbitRadius: 600, orbitHeight: 240 },
}
