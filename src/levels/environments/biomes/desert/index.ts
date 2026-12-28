import type { BiomeDefinition } from '../../shared/types'
import { PARTICLE_PRESETS } from '../../shared/particlePresets'
import { COLOR_RAMP } from './config'
import Decorations from './Decorations'
import Features from './Features'
import { createSandTerrainMaterial } from './sandRipples'
import { DESERT_SLIP } from './duneSlip.hot'
import { planWake } from '@/entities/spawning/sandWake'
import { PYRAMID } from './landmarks'
import { cityObstacles, jettyObstacles, layoutCity, layoutJetties } from './city'
import { desertObstacles, layoutDesert, mesaObstacles } from './desertLayout'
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
    ...jettyObstacles(layoutJetties(track)),
    ...mesaObstacles(layoutDesert(groundFn, track).mesas),
  ],
  hero: { x: PYRAMID.x, z: PYRAMID.z, focus: PYRAMID_HEIGHT * 0.4, orbitRadius: 1300, orbitHeight: 520 },
}
