import * as THREE from 'three'
import { DRAKE_PARTS, createHotFlashMaterial, withDrakePose } from './infernoEnemyAssets'
import { DRAKE_ROAR, poseDrake } from './drakePose.hot'
import type { Warmable } from './warmable'

/** The drake's hit flash, holding its roar (`DRAKE_ROAR`), lit warm (`createHotFlashMaterial`): one for every drake. */
export const DRAKE_ROAR_MAT = (() => {
  const roar = Array.from({ length: DRAKE_PARTS }, () => new THREE.Matrix4())
  poseDrake(roar, DRAKE_ROAR)
  return withDrakePose(createHotFlashMaterial(), { value: roar })
})()

/** For ShaderWarmup (`warmable.ts`). */
export const DRAKE_ROAR_WARMUP: readonly Warmable[] = [DRAKE_ROAR_MAT]
