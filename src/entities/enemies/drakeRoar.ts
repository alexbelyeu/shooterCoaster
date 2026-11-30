import * as THREE from 'three'
import { ENEMY_HIT_FLASH_MAT } from './SharedEnemyAssets'
import { DRAKE_PARTS, withDrakePose } from './infernoEnemyAssets'
import { DRAKE_ROAR, poseDrake } from './drakePose.hot'
import type { Warmable } from './warmable'

/** The drake's hit flash, holding its roar (`DRAKE_ROAR`): one for every drake. */
export const DRAKE_ROAR_MAT = (() => {
  const roar = Array.from({ length: DRAKE_PARTS }, () => new THREE.Matrix4())
  poseDrake(roar, DRAKE_ROAR)
  return withDrakePose(ENEMY_HIT_FLASH_MAT.clone(), { value: roar })
})()

/** For ShaderWarmup (`warmable.ts`). */
export const DRAKE_ROAR_WARMUP: readonly Warmable[] = [DRAKE_ROAR_MAT]
