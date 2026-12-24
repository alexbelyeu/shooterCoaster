import { useCallback, useRef } from 'react'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { BalloonBody, useBalloonSquash } from './balloonBody'
import { useGameStore } from '@/store/useGameStore'
import { GOLDEN_BALLOON_DEATH_STYLE } from '@/effects/deathStyles'
import { goldenBalloonRise } from './goldenBalloonMotion.hot'
import { GOLDEN_BODY_MAT, GOLDEN_GLINT_TIME, GOLDEN_STRING_MAT } from './SharedEnemyAssets'

/** Golden bonus balloon (brief: docs/art/ENEMIES.md, #1342): 5x points; floats off after 5 s of game time. */
const popGolden = () => useGameStore.getState().addFeat('goldenBalloon')

export default function GoldenBalloon(props: EnemyProps) {
  const spawnTime = useRef<number | null>(null)
  const [squashRef, squash] = useBalloonSquash()

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      GOLDEN_GLINT_TIME.value = time
      spawnTime.current ??= time
      mesh.position.y = spawnPos.y + goldenBalloonRise(time, spawnTime.current)
      if (time - spawnTime.current > 5) return 'escaped'
    },
    [],
  )

  const onHit = useCallback(() => {
    squash()
    popGolden()
  }, [squash])

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit} deathStyle={GOLDEN_BALLOON_DEATH_STYLE}>
      <BalloonBody id={props.id} squashRef={squashRef} material={GOLDEN_BODY_MAT} stringMaterial={GOLDEN_STRING_MAT} />
    </EnemyBase>
  )
}
