import { useMemo, useEffect } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { createRng } from '@/utils/rng'
import { scatterPositions } from '../../shared/scatter'
import { roundCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { pose } from '../../shared/paintedParts'
import { flatOnGround } from '../../shared/yawScaleMatrix'

/** Base radii (scale 1) the geometry and its contact shadow both read. */
const SHARD_BASE_RADIUS = 2
const BOULDER_RADIUS = 6

export default function VolcanicDecorations({ heightFn }: BiomeDecorationsProps) {
  const assets = useMemo(() => ({
    shardGeo: new THREE.ConeGeometry(SHARD_BASE_RADIUS, 15, 4),
    shardMat: new THREE.MeshPhongMaterial({ color: '#0a0a12', specular: '#4466aa', shininess: 80, flatShading: true }),
    poolGeo: new THREE.CircleGeometry(1, 24),
    poolMat: new THREE.MeshPhongMaterial({
      color: '#ff4400', emissive: '#ff2200', emissiveIntensity: 0.6, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
    }),
    emberGeo: new THREE.CircleGeometry(1, 16),
    emberMat: new THREE.MeshPhongMaterial({
      color: '#cc3300', emissive: '#ff4400', emissiveIntensity: 0.3, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
    }),
    boulderGeo: new THREE.DodecahedronGeometry(BOULDER_RADIUS, 0),
    boulderMat: new THREE.MeshPhongMaterial({ color: '#2a1a10', specular: '#443322', shininess: 20, flatShading: true }),
  }), [])
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])

  const shards = useMemo(() => {
    const rng = createRng(2514)
    return scatterPositions(createRng(2510), 150, 100, 5000, heightFn).map((p) => {
      const h = 8 + rng() * 17
      const tilt: [number, number, number] = [rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3]
      const sx = 1 + rng()
      const sz = 1 + rng()
      return { p, sx, sz, matrix: pose([p.x, p.y + h * 0.4, p.z], tilt, [sx, h / 15, sz]) }
    })
  }, [heightFn])

  const pools = useMemo(() => {
    const rng = createRng(2515)
    return scatterPositions(createRng(2511), 30, 200, 4000, heightFn, Math.PI / 6).map((p) => {
      const s = 8 + rng() * 12
      return pose([p.x, p.y + 5, p.z], flatOnGround(rng() * Math.PI * 2), [s, s * (0.6 + rng() * 0.4), 1])
    })
  }, [heightFn])

  const embers = useMemo(() => {
    const rng = createRng(2516)
    return scatterPositions(createRng(2512), 80, 50, 4500, heightFn).map((p) => {
      const s = 3 + rng() * 5
      return pose([p.x, p.y + 3, p.z], flatOnGround(rng() * Math.PI * 2), [s, s, 1])
    })
  }, [heightFn])

  const boulders = useMemo(() => {
    const rng = createRng(2517)
    return scatterPositions(createRng(2513), 60, 100, 4500, heightFn).map((p) => {
      const sx = 0.5 + rng() * 1.5
      const sy = 0.5 + rng() * 1.5
      const sz = 0.5 + rng() * 1.5
      const tilt: [number, number, number] = [rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5]
      return { p, sx, sz, matrix: pose([p.x, p.y + sy * 3, p.z], tilt, [sx, sy, sz]) }
    })
  }, [heightFn])

  useContactShadows(
    useMemo(
      () => [
        ...shards.map(({ p, sx, sz }) => roundCaster(p.x, p.z, SHARD_BASE_RADIUS * Math.max(sx, sz), 0.5, 1.2)),
        // Just inside the dodecahedron's corners.
        ...boulders.map(({ p, sx, sz }) => roundCaster(p.x, p.z, BOULDER_RADIUS * 0.92 * Math.max(sx, sz), 0.5, 0.8)),
      ],
      [shards, boulders],
    ),
  )

  const shardMatrices = useMemo(() => shards.map((s) => s.matrix), [shards])
  const boulderMatrices = useMemo(() => boulders.map((b) => b.matrix), [boulders])
  return (
    <>
      <StaticInstances geometry={assets.shardGeo} material={assets.shardMat} matrices={shardMatrices} />
      <StaticInstances geometry={assets.poolGeo} material={assets.poolMat} matrices={pools} />
      <StaticInstances geometry={assets.emberGeo} material={assets.emberMat} matrices={embers} />
      <StaticInstances geometry={assets.boulderGeo} material={assets.boulderMat} matrices={boulderMatrices} />
    </>
  )
}
