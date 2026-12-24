import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { geometryOf } from '@/levels/environments/shared/paintedParts'
import { isCoarsePointer, useQualityProfile } from '@/canvas/useRenderBudget'
import { gameTime } from '@/core/gameClock'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import { TEMPLE } from './config'
import { fireflies, fireflyCount } from './jungleLayout'
import { createFireflyMaterial, fireflyGeometry } from './jungleShaders'
import { templeTorches } from './templeGeometry'
import { useDispose } from '../../shared/useDispose'

/** The torches' glow and the flame at its heart (world units across), and the fireflies' size. */
const TORCH = { glow: 46, flame: 12 } as const
const FIREFLY_SIZE = 1.3

/**
 * The Jungle's Night Ride lights (#1296), mounted only at night: torches burning on the temple's ledges (two points draws, a
 * soft glow and its flame) and the fireflies along the ride (one, thinned on touch and at lower quality as the particle
 * fields are), all emissive, no lights.
 */
export default function JungleNight({ track, groundFn, glow }: { track: ArcTable; groundFn: HeightFunction; glow: number }) {
  const a = useMemo(() => {
    const dot = buildDotTexture()
    const torches = geometryOf({ position: templeTorches().flat() })
    const points = { map: dot, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }
    return {
      dot,
      torches,
      glowMat: new THREE.PointsMaterial({ ...points, color: new THREE.Color('#ff9a40').multiplyScalar(glow), size: TORCH.glow }),
      flameMat: new THREE.PointsMaterial({ ...points, color: new THREE.Color(2, 1.3, 0.5).multiplyScalar(glow), size: TORCH.flame }),
      flies: fireflyGeometry(fireflies(track, groundFn)),
      flyMat: createFireflyMaterial(dot, FIREFLY_SIZE),
    }
  }, [track, groundFn, glow])
  useDispose(a)
  const { particleScale } = useQualityProfile()
  useEffect(() => {
    const total = a.flies.getAttribute('position').count
    a.flies.setDrawRange(0, fireflyCount(total, isCoarsePointer, particleScale))
  }, [a, particleScale])

  useFrame(({ size, viewport }) => {
    const t = gameTime()
    a.glowMat.opacity = 0.7 + 0.1 * Math.sin(t * 11) + 0.08 * Math.sin(t * 6.7)
    a.flyMat.uniforms.uTime.value = t
    a.flyMat.uniforms.uScale.value = size.height * viewport.dpr * 0.5
  })

  return (
    <>
      <group position={[TEMPLE.x, TEMPLE.ground, TEMPLE.z]} rotation-y={TEMPLE.yaw}>
        <points geometry={a.torches} material={a.glowMat} />
        <points geometry={a.torches} material={a.flameMat} />
      </group>
      <points geometry={a.flies} material={a.flyMat} frustumCulled={false} />
    </>
  )
}
