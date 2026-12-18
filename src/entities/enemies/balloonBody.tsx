import { useCallback, useMemo, useRef, type RefObject } from 'react'
import type * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { gameTime } from '@/core/gameClock'
import { hashString } from '@/utils/rng'
import { BALLOON_SQUASH, stringSwing, stringTwist } from './balloonMotion.hot'
import { BALLOON_GEO, BALLOON_STRING_GEO, BALLOON_STRING_TOP, BALLOON_STRING_MAT } from './SharedEnemyAssets'

// Apart from Balloon.tsx: the golden balloon ships in shared JS, the balloon's flight in level 1's world chunk.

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
