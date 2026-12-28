import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { particleShare } from '@/canvas/graphicsQuality'
import { isCoarsePointer, useQualityProfile } from '@/canvas/useRenderBudget'
import { feedbackSeconds } from '@/testing/e2eState'
import { createCarGeometry, createCarMaterial } from './carModel'
import { driveTraffic, writeTraffic } from './traffic.hot'
import type { Traffic as TrafficLayout } from './trafficPaths'
import { liveLitAt } from './gridLights'
import { useDispose } from '../../shared/useDispose'

/**
 * The city's traffic (#324): every car in one instanced draw call, thinned by the quality's `particleScale`; scenery,
 * never raycast. The cars stop where Grid Down's blackout is (#1406, `liveLitAt`).
 */
export default function Traffic({ traffic, sunrise }: { traffic: TrafficLayout; sunrise: boolean }) {
  const { particleScale } = useQualityProfile()
  const geometry = useMemo(createCarGeometry, [])
  const material = useMemo(() => createCarMaterial(sunrise), [sunrise])
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geometry, material, traffic.count)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false
    m.raycast = () => {}
    return m
  }, [geometry, material, traffic])
  /** Seconds each car has driven. */
  const driven = useMemo(() => new Float32Array(traffic.count), [traffic])

  useEffect(() => {
    mesh.count = Math.round(traffic.count * particleShare(isCoarsePointer, particleScale))
  }, [mesh, traffic, particleScale])

  useDispose(mesh, geometry, material)

  useFrame((_, delta) => {
    driveTraffic(traffic, mesh.count, feedbackSeconds(delta), driven, liveLitAt)
    writeTraffic(traffic, mesh.count, driven, mesh.instanceMatrix.array as Float32Array)
    mesh.instanceMatrix.needsUpdate = true
  })

  return <primitive object={mesh} />
}
