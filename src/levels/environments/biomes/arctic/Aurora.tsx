import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import {
  AURORA_DEFAULT_INTENSITY,
  AURORA_INTENSITY_EVENT,
  createAuroraGeometry,
  createAuroraMaterial,
} from './aurora'
import { sceneSeconds } from '@/testing/e2eState'
import { levelTime } from '@/store/useGameStore'
import { auroraDown } from './shelfBreak.hot'
import { useDispose } from '../../shared/useDispose'

/** Units the curtain comes down as the Yeti's last cliffs fall (#2512): its bright edge onto the ridges. */
const FALL = 1100

/** `glow` scales the whole curtain, the Yeti's tell and roar included: a Night Ride's polar night burns it brighter (#994). */
export default function Aurora({ glow = 1 }: { glow?: number }) {
  const geometry = useMemo(() => createAuroraGeometry(), [])
  const material = useMemo(() => createAuroraMaterial(), [])
  const mesh = useRef<THREE.Mesh>(null)
  const target = useRef(AURORA_DEFAULT_INTENSITY)

  useEffect(() => {
    const onIntensity = (value: unknown) => {
      if (typeof value === 'number' && Number.isFinite(value)) target.current = Math.max(0, value)
    }
    eventBus.on(AURORA_INTENSITY_EVENT, onIntensity)
    return () => eventBus.off(AURORA_INTENSITY_EVENT, onIntensity)
  }, [])

  useDispose(geometry, material)

  useFrame(({ camera, clock }, delta) => {
    mesh.current?.position.copy(camera.position).setY(camera.position.y - FALL * auroraDown(levelTime()))
    const u = material.uniforms
    u.uTime.value = sceneSeconds(clock.elapsedTime)
    u.uIntensity.value += (target.current * glow - u.uIntensity.value) * Math.min(1, delta * 2)
  })

  return <mesh ref={mesh} name="Aurora" geometry={geometry} material={material} frustumCulled={false} />
}
