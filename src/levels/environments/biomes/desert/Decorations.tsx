import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { createRng } from '@/utils/rng'
import { scatterPositions } from '../../shared/scatter'
import { offSinkhole } from '@/entities/bosses/scorpionSinkhole'
import Cacti from './Cacti'
import { roundCaster, type ShadowCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import { useDispose } from '../../shared/useDispose'
import StaticInstances from '../../shared/StaticInstances'
import { pose } from '../../shared/paintedParts'

/** Desert ground clutter: rocks, tumbleweeds, bones, skulls, flowers. */
function DesertProps({ heightFn }: Pick<BiomeDecorationsProps, 'heightFn'>) {
  const { props, rockCasters } = useMemo(() => {
    /** `count` sites off the sinkhole between `minR` and `maxR` (seed `seed`), each placed by `at` drawing on its own seed + 5. */
    const scatter = (seed: number, count: number, minR: number, maxR: number, at: (p: { x: number; y: number; z: number }, rng: () => number) => THREE.Matrix4) => {
      const rng = createRng(seed + 5)
      return scatterPositions(createRng(seed), count, minR, maxR, heightFn).filter(offSinkhole).map((p) => at(p, rng))
    }
    const rockCasters: ShadowCaster[] = []
    const prop = (geometry: THREE.BufferGeometry, color: string, matrices: THREE.Matrix4[]) => ({
      geometry,
      material: new THREE.MeshPhongMaterial({ color, flatShading: true }),
      matrices,
    })
    return {
      rockCasters,
      props: [
        // Rocks
        prop(new THREE.DodecahedronGeometry(1, 0), '#8b6b4a', scatter(2330, 80, 300, 2800, (p, rng) => {
          const s = 3 + rng() * 10
          rockCasters.push(roundCaster(p.x, p.z, s * 0.85, 0.45, 0.8))
          return pose([p.x, p.y + s * 0.4, p.z], [rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5], [s, s * 0.6, s])
        })),
        // Tumbleweeds
        prop(new THREE.IcosahedronGeometry(1, 0), '#9a8a5a', scatter(2331, 30, 200, 2500, (p, rng) => {
          const s = 2 + rng() * 4
          return pose([p.x, p.y + s, p.z], [0, 0, 0], [s, s, s])
        })),
        // Bones
        prop(new THREE.CylinderGeometry(0.3, 0.5, 1, 4), '#e8dcc8', scatter(2332, 15, 500, 2500, (p, rng) =>
          pose([p.x, p.y + 1, p.z], [rng() * Math.PI, rng() * Math.PI, 0], [2, 6 + rng() * 4, 2]))),
        // Skulls
        prop(new THREE.SphereGeometry(1, 6, 6), '#e8dcc8', scatter(2333, 20, 400, 2500, (p, rng) => {
          const s = 2 + rng() * 2
          return pose([p.x, p.y + s * 0.4, p.z], [rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3], [s, s * 0.8, s * 0.9])
        })),
        // Flowers
        prop(new THREE.ConeGeometry(0.6, 1.2, 5), '#ff6644', scatter(2334, 15, 300, 2200, (p, rng) => {
          const s = 2 + rng() * 3
          return pose([p.x, p.y + s * 0.5, p.z], [0, 0, 0], [s, s, s])
        })),
      ],
    }
  }, [heightFn])
  useContactShadows(rockCasters)

  useDispose(props)

  return props.map((p, i) => <StaticInstances key={i} {...p} />)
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
