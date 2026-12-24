import { useLayoutEffect, type RefObject } from 'react'
import { useThree, type RootState } from '@react-three/fiber'
import type * as THREE from 'three'

/** Makes `ref`'s camera the scene's while it is mounted, at the canvas's aspect; the one before it comes back after. */
export function useSceneCamera(ref: RefObject<THREE.PerspectiveCamera | null>): void {
  const set = useThree((s) => s.set)
  const size = useThree((s) => s.size)
  useLayoutEffect(() => {
    const camera = ref.current!
    camera.aspect = size.width / size.height
    camera.updateProjectionMatrix()
  }, [ref, size])
  useLayoutEffect(() => {
    let before: RootState['camera']
    set(({ camera }) => {
      before = camera
      return { camera: ref.current! }
    })
    return () => set({ camera: before })
  }, [ref, set])
}
