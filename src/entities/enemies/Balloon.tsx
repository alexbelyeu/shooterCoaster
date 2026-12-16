import { useCallback, useMemo, useRef, type RefObject } from 'react'
import type * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { gameTime } from '@/core/gameClock'
import { hashString } from '@/utils/rng'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useBalloonFlight } from './useBalloonFlight'
import { useCalledBalloonPoints } from './calledBalloonPoints'
import { BALLOON_SQUASH, stringSwing, stringTwist } from './balloonMotion.hot'
import {
  BALLOON_GEO, BALLOON_STRING_GEO, BALLOON_STRING_TOP,
  BALLOON_BODY_MATS, BALLOON_STRING_MAT,
} from './SharedEnemyAssets'

/**
 * A party balloon (brief: docs/art/ENEMIES.md, #1342). Its colour is the spawner's (`barkerCall.ts` `balloonColour`), so
 * on a level the barker calls (#1367) the draw, the double points and its reflections (`mirrorMaze.ts`) agree.
 */
export default function Balloon(props: EnemyProps) {
  const updatePosition = useBalloonFlight(props)
  const pointsAtHit = useCalledBalloonPoints(props.colour ?? 0, props.scoreValue)
  const [squashRef, squash] = useBalloonSquash()
  return (
    <EnemyBase {...props} updatePosition={updatePosition} pointsAtHit={pointsAtHit} onHit={squash}>
      <BalloonBody id={props.id} squashRef={squashRef} material={BALLOON_BODY_MATS[props.colour ?? 0]} />
    </EnemyBase>
  )
}

export function useBalloonSquash() {
  const ref = useRef<THREE.Group>(null)
  const squash = useCallback(() => ref.current?.scale.set(...BALLOON_SQUASH), [])
  return [ref, squash] as const
}

interface BalloonBodyProps {
  /** Seeds the string's swing phase. */
  id: string
  material: THREE.Material
  stringMaterial?: THREE.Material
  squashRef?: RefObject<THREE.Group | null>
}

export function BalloonBody({ id, material, stringMaterial = BALLOON_STRING_MAT, squashRef }: BalloonBodyProps) {
  const phase = useMemo(() => (hashString(id) % 6283) / 1000, [id])
  const stringRef = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const s = stringRef.current
    if (!s) return
    const t = gameTime()
    s.rotation.set(0, stringTwist(t, phase), stringSwing(t, phase))
  })
  return (
    <group ref={squashRef}>
      <mesh geometry={BALLOON_GEO} material={material} />
      <mesh ref={stringRef} position={BALLOON_STRING_TOP} geometry={BALLOON_STRING_GEO} material={stringMaterial} />
    </group>
  )
}
