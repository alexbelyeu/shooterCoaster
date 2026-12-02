import type { BiomeDefinition } from '../../shared/types'
import { PARTICLE_PRESETS } from '../../shared/particlePresets'
import { COLOR_RAMP, TREES } from './config'
import Decorations from './Decorations'
import Features from './Features'
import { createLawnTerrainMaterial } from './grass'
import { RIDES } from './parkSpec'
import { runawayRoll } from './runawayWheel'
import { spillRing, type WheelPose } from './runawayWheel.hot'

/** The park's biggest Ferris wheel. */
const ferrisWheel = RIDES.filter((r) => r.kind === 'ferrisWheel').reduce((a, b) => (b.radius > a.radius ? b : a))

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
  hero: { x: ferrisWheel.x, z: ferrisWheel.z, focus: ferrisWheel.radius, orbitRadius: 380, orbitHeight: 220 },
}
