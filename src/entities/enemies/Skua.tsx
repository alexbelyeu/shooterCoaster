import { useCallback, useState } from 'react'
import * as THREE from 'three'
import type { EnemyProps } from './EnemyBase'
import FlapBird from './FlapBird'
import { FleetMesh } from './useFleetSeat'
import { ENEMY_HIT_FLASH_MAT } from './SharedEnemyAssets'
import { SKUA_EYES_FLEET, SKUA_FLEET } from './arcticEnemyAssets'
import { CROW_FLINCH_MAT, birdWingPose } from './birdEnemyAssets'
import { SKUA_FLEE } from './slipAway.hot'

/**
 * An Antarctic skua (docs/art/ENEMIES.md, #1060): the crow's flight on a brown gull with pale wing flashes, the whole flock
 * in two draw calls (#2467); one left too long once seen flies off (`SKUA_FLEE`).
 */
export default function Skua(props: EnemyProps) {
  const [own] = useState(() => ({ flap: new THREE.Vector2() }))
  const pose = useCallback((phase: number, tuck: number) => void birdWingPose(phase, own.flap, tuck), [own])
  const model = (
    <>
      <FleetMesh fleet={SKUA_FLEET} flash={CROW_FLINCH_MAT} userData={own} />
      <FleetMesh fleet={SKUA_EYES_FLEET} flash={ENEMY_HIT_FLASH_MAT} />
    </>
  )
  return <FlapBird {...props} flee={SKUA_FLEE} model={model} pose={pose} />
}
