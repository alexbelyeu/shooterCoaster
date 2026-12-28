import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { createRng } from '@/utils/rng'
import { scatterPositions } from '../../shared/scatter'
import { roundCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import { mergePainted } from '../../shared/paintedParts'
import StaticInstances from '../../shared/StaticInstances'
import { useDispose } from '../../shared/useDispose'
import { scatterNearTrack } from '../../shared/trackScatter'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'
import { createCalderaTerrainMaterial } from './lakeLight'
import { dragon } from './dragon'
import { lavaArch } from './lavaArch'
import { throatRocks } from './throat'
import { volcanoBaseY } from './volcanoShared'
import { shardGroup } from './wake'

/** A shard group's footprint at scale 1, for its contact shadow. */
const SHARD_RADIUS = 16

export default function VolcanicDecorations({ heightFn, groundFn, track }: BiomeDecorationsProps) {
  const assets = useMemo(() => ({
    shardGeo: shardGroup(),
    // The ground's own material: the lake burns at a rock's foot and leaves its top black.
    rockMat: createCalderaTerrainMaterial(),
    poolGeo: new THREE.CircleGeometry(1, 24).scale(1, 0.8, 1).rotateX(-Math.PI / 2),
    poolMat: new THREE.MeshBasicMaterial({ color: '#e63000', transparent: true, opacity: 0.85 }),
  }), [])
  useDispose(assets)

  const shards = useMemo(() => {
    const rng = createRng(2510)
    return scatterNearTrack({
      count: 150, track, heightFn: groundFn, minDist: 80, maxDist: 1600, maxRadius: 5000, maxSlope: Math.PI / 4, bias: 1.6, rng,
    })
      .filter((p) => Math.hypot(p.x - VOLCANO_SITE.x, p.z - VOLCANO_SITE.z) > VOLCANO.baseRadius)
      .map((p) => {
        const scale = 0.5 + rng() ** 2 * 1.3
        return { ...p, y: p.y - 5 * scale, yaw: rng() * Math.PI * 2, scale }
      })
  }, [groundFn, track])

  const pools = useMemo(() => {
    const rng = createRng(2515)
    return scatterPositions(createRng(2511), 30, 200, 4000, heightFn, heightFn, Math.PI / 6).map((p) => ({ ...p, y: p.y + 5, yaw: rng() * Math.PI * 2, scale: 8 + rng() * 12 }))
  }, [heightFn])

  const rocks = useMemo(() => mergePainted([dragon(groundFn), ...lavaArch(), ...throatRocks(volcanoBaseY(heightFn))]), [groundFn, heightFn])
  useDispose(rocks)

  useContactShadows(
    useMemo(() => shards.map(({ x, z, scale }) => roundCaster(x, z, SHARD_RADIUS * scale, 0.5, 1.2)), [shards]),
  )

  return (
    <>
      <StaticInstances geometry={assets.shardGeo} material={assets.rockMat} placements={shards} />
      <StaticInstances geometry={assets.poolGeo} material={assets.poolMat} placements={pools} />
      <mesh geometry={rocks} material={assets.rockMat} />
    </>
  )
}
