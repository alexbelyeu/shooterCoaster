import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { gameTime } from '@/core/gameClock'
import { SHOAL_SHIMMER_GEO, SHOAL_SHIMMER_MAT } from './oceanEnemyAssets'
import { createShoalPatch, shoalPatch, type Shoal } from './shoalFlee.hot'

/** Just over the swell's highest crest (`waterWaves.ts`, ±6.5), so it never z-fights the water. */
const SHIMMER_Y = WATER_Y + 7

/** One dark shimmer over a flying-fish shoal's waiting fish (#1614, #1921): `EnemySpawner` mounts one per `shoal` wave. */
export default function ShoalShimmer({ shoal }: { shoal: Shoal }) {
  const ref = useRef<THREE.Mesh>(null)
  const [patch] = useState(createShoalPatch)
  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    shoalPatch(shoal, gameTime(), patch)
    mesh.visible = patch.long > 0
    if (!mesh.visible) return
    mesh.position.set(patch.x, SHIMMER_Y, patch.z)
    mesh.rotation.y = -patch.angle
    mesh.scale.set(patch.long, 1, patch.wide)
  })
  return <mesh ref={ref} geometry={SHOAL_SHIMMER_GEO} material={SHOAL_SHIMMER_MAT} visible={false} />
}
