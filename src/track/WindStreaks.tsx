import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createWindStreakMaterial } from './windStreakMaterial'
import { BEHIND_VIEWMODEL_CLIP_Z, CAMERA_LAYER_ORDER } from '@/core/cameraLayers'
import { STREAK_COUNT, STREAK_INNER_RADIUS, streakLayout } from './windStreaks'

/** Written by CoasterCamera each frame: opacity (0 hides the mesh) and the streak clock (s). */
export interface StreakDrive {
  opacity: number
  time: number
}

function buildGeometry(): THREE.BufferGeometry {
  const layout = streakLayout(STREAK_COUNT)
  const corners = [0, -1, 1, -1, 1, 1, 0, -1, 1, 1, 0, 1]
  const corner = new Float32Array(STREAK_COUNT * 12)
  const streak = new Float32Array(STREAK_COUNT * 24)
  for (let i = 0; i < STREAK_COUNT; i++) {
    corner.set(corners, i * 12)
    for (let v = 0; v < 6; v++) streak.set(layout.subarray(i * 4, i * 4 + 4), i * 24 + v * 4)
  }
  const geometry = new THREE.BufferGeometry()
  // `position` is unused by the shader but three needs it for the vertex count.
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STREAK_COUNT * 18), 3))
  geometry.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
  geometry.setAttribute('aStreak', new THREE.BufferAttribute(streak, 4))
  return geometry
}

/** Transparent, after the world's transparents; depth-tested just behind the gun so the gun stays on top. */
export default function WindStreaks({ drive }: { drive: StreakDrive }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const geometry = useMemo(buildGeometry, [])
  const material = useMemo(createWindStreakMaterial, [])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const visible = drive.opacity > 0.002
    if (mesh.visible !== visible) mesh.visible = visible
    if (!visible) return
    material.uniforms.uOpacity.value = drive.opacity
    material.uniforms.uTime.value = drive.time
  })

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      visible={false}
      frustumCulled={false}
      renderOrder={CAMERA_LAYER_ORDER.streaks}
    />
  )
}
