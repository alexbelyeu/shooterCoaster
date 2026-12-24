import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { isCoarsePointer, useQualityProfile } from '@/canvas/useRenderBudget'
import { windNow } from '@/combat/crosswind.hot'
import { gameTime } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { createStreakGeometry, createStreakMaterial, stepStreaks } from '@/levels/environments/shared/viewStreaks'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { stepFlagSwing, type FlagSwing } from './flagSwing'
import { STREAMERS } from './gustTells'

/**
 * The crosswind's tells in the world (#1468), from the gust blowing now (`windNow`, #1398): cloud streamers racing across
 * the view downwind (one draw, shown only while a gust blows; hidden, `ShaderWarmup` still compiles it), and the poses of
 * the harbour's windsocks and pennants (`swing`, drawn with the harbour), limp between gusts and streaming downwind in one.
 */
export default function WindTells({ swing }: { swing: FlagSwing }) {
  const count = Math.round(STREAMERS.count * useQualityProfile().particleScale * (isCoarsePointer ? 0.5 : 1))
  const streamers = useMemo(() => ({
    geometry: createStreakGeometry(count, 'crosswind'),
    material: createStreakMaterial(STREAMERS),
  }), [count])
  const meshRef = useRef<THREE.Mesh>(null)
  useDispose(streamers.geometry, streamers.material)

  useFrame(({ camera }) => {
    const t = gameTime()
    stepStreaks(streamers.material, camera, t)
    // `windNow()` reads 0 off play: paused (and in photo mode) hold the gust's last look, as the kites do (#1530)
    if (useGameStore.getState().phase === 'paused') return
    const wind = windNow()
    streamers.geometry.instanceCount = Math.round(count * Math.abs(wind))
    if (meshRef.current) meshRef.current.visible = streamers.geometry.instanceCount > 0
    const { uDir } = streamers.material.uniforms
    uDir.value.x = Math.sign(wind || 1) * Math.abs(uDir.value.x)
    stepFlagSwing(swing, wind, camera, t)
  })

  return (
    <mesh
      ref={meshRef}
      geometry={streamers.geometry}
      material={streamers.material}
      visible={false}
      frustumCulled={false}
      renderOrder={10}
      name="crosswind-streamers"
    />
  )
}
