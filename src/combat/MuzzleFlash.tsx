import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createMuzzleFlashMaterial } from './muzzleFlashMaterial'
import { CAMERA_LAYER_ORDER } from '@/core/cameraLayers'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { feedbackSeconds } from '@/testing/e2eState'
import { MUZZLE_FLASH_MS, isFeedbackHeld, lastShot, type Player } from './hitFeedback'
import { WEAPONS } from './weapons/weaponTypes'

/** Barrel tip (camera space) and flash size, written by WeaponViewModel each frame before this renders. */
export interface MuzzleAnchor {
  tip: THREE.Vector3
  size: number
}

/** Additive muzzle flash at the gun's barrel tip; one reused mesh, hidden (0 draw calls) when idle. */
export default function MuzzleFlash({ anchor, player }: { anchor: MuzzleAnchor; player: Player }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const remainingMs = useRef(0)

  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const material = useMemo(createMuzzleFlashMaterial, [])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useEffect(() => {
    const onFire = () => {
      const mesh = meshRef.current
      if (!mesh || lastShot.player !== player) return
      remainingMs.current = MUZZLE_FLASH_MS
      // Random roll + scale so consecutive flashes don't look stamped.
      mesh.rotation.z = Math.random() * Math.PI * 2
      const s = 0.85 + Math.random() * 0.3
      mesh.userData.flashScale = s
      material.uniforms.uSpikes.value = Math.random() < 0.5 ? 6 : 8
      material.uniforms.uColor.value.setRGB(...WEAPONS[lastShot.weapon].muzzleColor)
    }
    eventBus.on('weapon:fire', onFire)
    return () => eventBus.off('weapon:fire', onFire)
  }, [material, player])

  useFrame((_, delta) => {
    const mesh = meshRef.current
    if (!mesh) return
    if (remainingMs.current <= 0) {
      if (mesh.visible) mesh.visible = false
      return
    }

    const t = Math.min(remainingMs.current / MUZZLE_FLASH_MS, 1) // 1 → 0
    const s = anchor.size * ((mesh.userData.flashScale as number) ?? 1) * (0.75 + 0.25 * t)
    mesh.scale.set(s, s, 1)
    mesh.position.copy(anchor.tip)
    material.uniforms.uIntensity.value = t
    mesh.visible = true

    if (!isFeedbackHeld()) {
      const timeScale = useGameStore.getState().timeScale
      remainingMs.current -= feedbackSeconds(delta) * timeScale * 1000
    }
  })

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      visible={false}
      frustumCulled={false}
      renderOrder={CAMERA_LAYER_ORDER.muzzleFlash}
    />
  )
}
