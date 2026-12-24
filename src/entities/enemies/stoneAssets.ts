import * as THREE from 'three'
import { withRim } from './enemyRim'
import type { Warmable } from './warmable'

// A pest in the Medusa's gaze (#1892) wears this until the stone cracks off: a darker grey than the stone she spreads over the
// hall (`petrifyShader.ts`), with a bright chalk rim, so a statue reads on the pale floor and against her.
export const ENEMY_STONE_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#5e5a54',
  emissive: '#2a2825',
  emissiveIntensity: 0.6,
  // Hewn facets, and the only true normals a dust bunny has: its roll morphs positions, so smooth ones turned it half white (#2260).
  flatShading: true,
}), { color: '#f4f0e6', intensity: 1, power: 1.8 })

/** For ShaderWarmup: the gym's alone, the Medusa's world. */
export const STONE_WARMUP: readonly Warmable[] = [ENEMY_STONE_MAT]
