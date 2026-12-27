import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { oceanLayout, type SeabedProp } from './seaPlacement'
import { ROCK_FOOTPRINT, ROCK_RINGS, STACK_FOOTPRINT, STACK_RINGS } from './seaDimensions'
import { createBreachingRockGeometry, createCoralClusterGeometry, createGullGeometry, createKelpClumpGeometry, createSeaStackGeometry } from './seaProps'
import { createCoralMaterial, createFoamMaterial, createFoamRingGeometry, createGullMaterial, createKelpMaterial, createRockMaterial } from './seaMaterials'
import { roundCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import { profileRadiusAt, type RockRing } from '../../shared/ringedRock'
import StaticInstances from '../../shared/StaticInstances'
import { yawScaleMatrix } from '../../shared/yawScaleMatrix'
import { useDispose } from '../../shared/useDispose'
import { createRng } from '@/utils/rng'
import { sceneSeconds } from '@/testing/e2eState'

// Warm tints only: coral must not share a hue with the jellyfish (pastel pink, blue, lilac, mint).
const CORAL_TINTS = [0xffffff, 0xffd2b0, 0xffe48a, 0xffb39a]

const BANK = 0.35
// Big enough to read as birds (not specks) above stacks 1300+ units away.
const GULL_SCALE = 1.6

/** Inner edge tucked just inside the rock where it crosses the water. */
const foamMatrix = (rings: readonly RockRing[]) => (p: SeabedProp) =>
  yawScaleMatrix({ x: p.x, y: 0, z: p.z }, p.yaw, profileRadiusAt(rings, -p.y / p.scale) * p.scale * 0.85)

/** The sea's stacks and breaching rocks with foam round them, the reef's coral and kelp, and the gulls. */
export default function OceanDecorations({ groundFn, track, atmosphere: { fogFar } }: BiomeDecorationsProps) {
  const layout = useMemo(() => oceanLayout(groundFn, track), [groundFn, track])
  const { foam, kelp, gull, bird, props, casters } = useMemo(() => {
    const { stacks, rocks, coral } = layout
    const cast = (rocks: readonly SeabedProp[], footprint: number, spread: number) => rocks.map((r) => roundCaster(r.x, r.z, footprint * r.scale, 0.55, spread))
    const rock = createRockMaterial()
    const foam = createFoamMaterial(fogFar * 0.4, fogFar)
    const kelp = createKelpMaterial()
    const gull = { ...createGullMaterial(), geometry: createGullGeometry() }
    const bird = new THREE.Object3D()
    bird.scale.setScalar(GULL_SCALE)
    const rng = createRng(77)
    return {
      foam,
      kelp,
      gull,
      bird,
      casters: [...cast(stacks, STACK_FOOTPRINT, 0.5), ...cast(rocks, ROCK_FOOTPRINT, 0.7)],
      props: [
        { placements: stacks, geometry: createSeaStackGeometry(), material: rock },
        { placements: rocks, geometry: createBreachingRockGeometry(), material: rock },
        // After the water (renderOrder 0), which writes no depth.
        { matrices: [...stacks.map(foamMatrix(STACK_RINGS)), ...rocks.map(foamMatrix(ROCK_RINGS))], geometry: createFoamRingGeometry(), material: foam.material, renderOrder: 1 },
        {
          placements: coral,
          colors: coral.map(() => new THREE.Color(CORAL_TINTS[Math.floor(rng() * CORAL_TINTS.length)])),
          geometry: createCoralClusterGeometry(),
          material: createCoralMaterial(0.22),
        },
        { placements: layout.kelp, geometry: createKelpClumpGeometry(), material: kelp.material },
      ],
    }
  }, [layout, fogFar])
  const gulls = useRef<THREE.InstancedMesh>(null)

  // On the seabed: the water blends over them.
  useContactShadows(casters)
  useDispose(props, gull)

  useFrame(({ clock }) => {
    const t = sceneSeconds(clock.elapsedTime)
    foam.uTime.value = kelp.uTime.value = gull.uTime.value = t
    const mesh = gulls.current
    if (!mesh) return
    for (let i = 0; i < layout.gulls.length; i++) {
      const o = layout.gulls[i]
      const a = o.phase + o.speed * t
      const dir = Math.sign(o.speed)
      bird.position.set(o.cx + Math.cos(a) * o.radius, o.y + Math.sin(t * 0.4 + o.phase) * 6, o.cz + Math.sin(a) * o.radius)
      // Nose (+z) along the direction of travel, banked into the turn.
      bird.rotation.set(0, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), BANK * dir, 'YXZ')
      bird.updateMatrix()
      mesh.setMatrixAt(i, bird.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      {props.map((p, i) => <StaticInstances key={i} {...p} />)}
      {layout.gulls.length > 0 && <instancedMesh ref={gulls} args={[gull.geometry, gull.material, layout.gulls.length]} frustumCulled={false} />}
    </>
  )
}
