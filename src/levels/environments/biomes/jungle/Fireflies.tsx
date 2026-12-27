import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { isCoarsePointer, useQualityProfile } from '@/canvas/useRenderBudget'
import { gameTime } from '@/core/gameClock'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { fireflyCount } from './jungleLayout'
import { createFireflyMaterial, fireflyGeometry } from './jungleShaders'
import { useDispose } from '../../shared/useDispose'

/** The Night Ride's fireflies (#1296) at `flies`, `size` world units across, faded by the uniform `on`: one draw, thinned on touch and at lower quality as the particle fields are. */
export default function Fireflies({ flies, size, on }: { flies: Parameters<typeof fireflyGeometry>[0]; size: number; on?: { value: number } }) {
  const a = useMemo(() => {
    const dot = buildDotTexture()
    return { dot, geometry: fireflyGeometry(flies), material: createFireflyMaterial(dot, on) }
  }, [flies, on])
  useDispose(a)
  const { particleScale } = useQualityProfile()
  useEffect(() => a.geometry.setDrawRange(0, fireflyCount(flies.length, isCoarsePointer, particleScale)), [a, flies, particleScale])

  useFrame(({ size: { height }, viewport }) => {
    a.material.uniforms.uTime.value = gameTime()
    a.material.uniforms.uScale.value = size * height * viewport.dpr * 0.5
  })

  return <points geometry={a.geometry} material={a.material} frustumCulled={false} />
}
