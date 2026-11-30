import type * as THREE from 'three'
import type { EnemyFleet } from './enemyFleet'

/**
 * What `ShaderWarmup` compiles for an asset module (#1188): each of its materials (an array for colour variants), each
 * fleet (`enemyFleet.ts`: another, instanced program of its material) and any specimen mesh standing for a variant a
 * plain mesh can't (the dust bunny's morph). An asset module lists all of them in its `*_WARMUP`, which the core's
 * (`SharedEnemyAssets`) or its world's (`World.warmup`) hands on; `warmable.test.ts` fails for one left out.
 */
export type Warmable = THREE.Material | readonly THREE.Material[] | EnemyFleet | THREE.Mesh
