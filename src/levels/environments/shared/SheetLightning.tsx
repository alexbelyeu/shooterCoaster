import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { levelTime } from '@/store/useGameStore'
import { ADDITIVE } from './lampGlow'
import { useDispose } from './useDispose'

interface Props {
  /** `skyGlowDisc`'s shape; a stable function, or the mesh is rebuilt every render. */
  geometry: () => THREE.BufferGeometry
  at: { x: number; y: number; z: number; radius: number }
  /** 0..1 at a level second (`sheetLevel`). */
  level: (t: number) => number
}

export default function SheetLightning({ geometry: build, at, level }: Props) {
  const geometry = useMemo(build, [build])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ ...ADDITIVE, vertexColors: true, fog: false }), [])
  useDispose(geometry, material)
  const sheet = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => {
    if (!sheet.current) return
    const now = level(levelTime())
    sheet.current.visible = now > 0
    material.color.setScalar(now)
    sheet.current.lookAt(camera.position)
  })
  return <mesh ref={sheet} geometry={geometry} material={material} position={[at.x, at.y, at.z]} scale={at.radius} visible={false} />
}
