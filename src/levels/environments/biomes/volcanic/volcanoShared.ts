import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { VolcanoFlood } from '../../Volcano'
import { createLavaMaterial } from '../../LavaShader'
import { VOLCANO_SITE } from '../../volcanoGeometry'

/** What the volcanic Features shares with its world's mechanics (`mechanics/`): the plug, the Overflow, the lava bombs. */

/** The volcano's base height on the terrain under the props (its crater is `VOLCANO.height` above it). */
export function volcanoBaseY(heightFn: HeightFunction): number {
  return heightFn(VOLCANO_SITE.x, VOLCANO_SITE.z)
}

/**
 * The plug's blow-out light on the cone's inside (#1379): `VolcanoPlug` drives it (and zeroes it each run and on unmount),
 * the Volcano's rock shader draws it. One volcano is mounted at a time.
 */
export const CONE_FLOOD: VolcanoFlood = { uFlood: { value: 0 }, uFloodAt: { value: new THREE.Vector3() } }

/** The streaks of lava down the volcano's flanks (Features') and down the Overflow's flows. Caller disposes; it ticks `uTime`. */
export function createFlowMaterial(octaves: number): THREE.ShaderMaterial {
  return createLavaMaterial(0.12, 1.8, 'streak', octaves)
}
