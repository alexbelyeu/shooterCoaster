import type { BiomeDefinition } from '../../shared/types'
import { PARTICLE_PRESETS } from '../../shared/particlePresets'
import { COLOR_RAMP, TREES } from './config'
import Decorations from './Decorations'
import Features from './Features'
import { createLawnTerrainMaterial } from '@/levels/environments/shared/lawn'
import { ROLL_HUB, RUNAWAY_WHEEL, restSpot, rollPath, runawayRoll } from './runawayWheel'
import { spillRing, type WheelPose } from './runawayWheel.hot'


export const themePark: BiomeDefinition = {
  colorRamp: COLOR_RAMP,
  trees: TREES,
  createTerrainMaterial: createLawnTerrainMaterial,
  Decorations,
  Features,
  particles: PARTICLE_PRESETS.parkPollen,
  // Prize balloons flung from the runaway wheel's gondolas, wherever it has rolled to (#1372).
  spill: (groundFn, track, speeds) => {
    const roll = runawayRoll(track, speeds, [])
    const pose = {} as WheelPose
    return (ridden, out) => spillRing(roll, ridden, groundFn, pose, out)
  },
  // The intro frames the big wheel on its stand; by the results it has rolled to rest against a carousel, so the orbit circles it there.
  hero: {
    x: RUNAWAY_WHEEL.x,
    z: RUNAWAY_WHEEL.z,
    focus: RUNAWAY_WHEEL.radius,
    orbitRadius: 380,
    orbitHeight: 220,
    results: { ...restSpot(rollPath()), focus: ROLL_HUB },
  },
}
