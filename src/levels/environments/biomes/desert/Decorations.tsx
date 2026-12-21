import { useMemo, useEffect } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { createRng } from '@/utils/rng'
import { scatterPositions } from '../../shared/scatter'
import { offSinkhole } from '@/entities/bosses/scorpionSinkhole'
import Cacti from './Cacti'
import { roundCaster, type ShadowCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { eulerScaleMatrix } from '../../shared/yawScaleMatrix'

const NO_TURN = new THREE.Euler()

/** Desert ground clutter: rocks, tumbleweeds, bones, skulls, flowers. */
function DesertProps({ heightFn }: Pick<BiomeDecorationsProps, 'heightFn'>) {
  const assets = useMemo(() => {
    const mat = (color: string) => new THREE.MeshPhongMaterial({ color, flatShading: true })
    return {
      rockGeo: new THREE.DodecahedronGeometry(1, 0), rockMat: mat('#8b6b4a'),
      twGeo: new THREE.IcosahedronGeometry(1, 0), twMat: mat('#9a8a5a'),
      boneGeo: new THREE.CylinderGeometry(0.3, 0.5, 1, 4), boneMat: mat('#e8dcc8'),
      skullGeo: new THREE.SphereGeometry(1, 6, 6), skullMat: mat('#e8dcc8'),
      flowerGeo: new THREE.ConeGeometry(0.6, 1.2, 5), flowerMat: mat('#ff6644'),
    }
  }, [])
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])

  const { rocks, rockCasters, tumbleweeds, bones, skulls, flowers } = useMemo(() => {
    /** `count` sites off the sinkhole between `minR` and `maxR` (seed `seed`), each placed by `at` drawing on its own seed + 5. */
    const scatter = (seed: number, count: number, minR: number, maxR: number, at: (p: { x: number; y: number; z: number }, rng: () => number) => THREE.Matrix4) => {
      const rng = createRng(seed + 5)
      return scatterPositions(createRng(seed), count, minR, maxR, heightFn).filter(offSinkhole).map((p) => at(p, rng))
    }
    const rockCasters: ShadowCaster[] = []
    return {
      rocks: scatter(2330, 80, 300, 2800, (p, rng) => {
        const s = 3 + rng() * 10
        rockCasters.push(roundCaster(p.x, p.z, s * 0.85, 0.45, 0.8))
        return eulerScaleMatrix(p.x, p.y + s * 0.4, p.z, new THREE.Euler(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5), s, s * 0.6, s)
      }),
      rockCasters,
      tumbleweeds: scatter(2331, 30, 200, 2500, (p, rng) => {
        const s = 2 + rng() * 4
        return eulerScaleMatrix(p.x, p.y + s, p.z, NO_TURN, s, s, s)
      }),
      bones: scatter(2332, 15, 500, 2500, (p, rng) =>
        eulerScaleMatrix(p.x, p.y + 1, p.z, new THREE.Euler(rng() * Math.PI, rng() * Math.PI, 0), 2, 6 + rng() * 4, 2)),
      skulls: scatter(2333, 20, 400, 2500, (p, rng) => {
        const s = 2 + rng() * 2
        return eulerScaleMatrix(p.x, p.y + s * 0.4, p.z, new THREE.Euler(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3), s, s * 0.8, s * 0.9)
      }),
      flowers: scatter(2334, 15, 300, 2200, (p, rng) => {
        const s = 2 + rng() * 3
        return eulerScaleMatrix(p.x, p.y + s * 0.5, p.z, NO_TURN, s, s, s)
      }),
    }
  }, [heightFn])
  useContactShadows(rockCasters)

  return (
    <>
      <StaticInstances geometry={assets.rockGeo} material={assets.rockMat} matrices={rocks} />
      <StaticInstances geometry={assets.twGeo} material={assets.twMat} matrices={tumbleweeds} />
      <StaticInstances geometry={assets.boneGeo} material={assets.boneMat} matrices={bones} />
      <StaticInstances geometry={assets.skullGeo} material={assets.skullMat} matrices={skulls} />
      <StaticInstances geometry={assets.flowerGeo} material={assets.flowerMat} matrices={flowers} />
    </>
  )
}

/** Every scatter has its own fixed seed, so the layout is the same each visit. */
export default function DesertDecorations({ heightFn }: BiomeDecorationsProps) {
  return (
    <>
      <Cacti heightFn={heightFn} />
      <DesertProps heightFn={heightFn} />
    </>
  )
}
