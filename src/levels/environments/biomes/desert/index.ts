import type { BiomeDefinition } from '../../shared/types'
import { PARTICLE_PRESETS } from '../../shared/particlePresets'
import { COLOR_RAMP } from './config'
import Decorations from './Decorations'
import Features from './Features'
import { createSandTerrainMaterial } from './sandRipples'
import { DESERT_SLIP } from './duneSlip.hot'
import { planWake } from '@/entities/spawning/sandWake'
import { PYRAMID } from './landmarks'
import { cityObstacles, layoutCity } from './city'
import { desertObstacles, layoutDesert, MESA_FOOTPRINT, MESA_HEIGHT } from './desertLayout'
import { PYRAMID_HEIGHT } from '../../landmarkDimensions'

export const desert: BiomeDefinition = {
  colorRamp: COLOR_RAMP,
  trees: null,
  createTerrainMaterial: createSandTerrainMaterial,
  Decorations,
  Features,
  slip: DESERT_SLIP,
  wake: planWake,
  particles: PARTICLE_PRESETS.desertDust,
  keepOff: (groundFn, track) => desertObstacles(layoutDesert(groundFn, track).mesas),
  tall: (groundFn, track) => [
    ...cityObstacles(layoutCity(groundFn, track)),
    ...layoutDesert(groundFn, track).mesas.map(({ x, y, z, scale }) => ({ x, z, r: MESA_FOOTPRINT * scale, top: y + MESA_HEIGHT * scale })),
  ],
  hero: { x: PYRAMID.x, z: PYRAMID.z, focus: PYRAMID_HEIGHT * 0.4, orbitRadius: 1300, orbitHeight: 520 },
}
