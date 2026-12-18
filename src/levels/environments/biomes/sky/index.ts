import type { BiomeDefinition } from '@/levels/environments/shared/types'
import { PARTICLE_PRESETS } from '@/levels/environments/shared/particlePresets'
import { CLOUD_Y, COLOR_RAMP, HARBOUR, LANDMARK_SITE, LIGHTHOUSE, TOWER_FADE } from './config'
import { createCloudSeaMaterial } from './cloudSea'
import Features from './Features'
import { skyFloor } from './skyLayout'

/**
 * Sky Harbour (level9, #1172): floating islands at dawn over a sea of cloud. No ground but Harbour Island's turf: elsewhere its
 * floor is the cloud sea's top, far under the ride, which the terrain mesh draws as cloud (`cloudSea.ts`), so the track's towers
 * sink into the clouds; over the harbour they stand on the turf (`skyFloor`).
 */
export const sky: BiomeDefinition = {
  colorRamp: COLOR_RAMP,
  trees: null,
  floor: skyFloor,
  floorAsDrawn: true,
  towerHaze: { y: CLOUD_Y, fade: TOWER_FADE },
  createTerrainMaterial: createCloudSeaMaterial,
  Features,
  particles: PARTICLE_PRESETS.skyVapour,
  hero: { x: LANDMARK_SITE.x, z: LANDMARK_SITE.z, ground: HARBOUR.top, focus: LIGHTHOUSE.height * 0.6, orbitRadius: 520, orbitHeight: 220 },
}
