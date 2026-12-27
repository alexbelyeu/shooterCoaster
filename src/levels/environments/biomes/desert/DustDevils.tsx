import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { dustDevilCenter, type DustDevil } from './desertLayout'
import { useDispose } from '../../shared/useDispose'
import { sceneSeconds } from '@/testing/e2eState'
import { patchShader } from '../../shared/patchShader'

/** Rings stacked per column. */
const RINGS = 10
const DUST_COLOR = 0xb08356
const DUST_OPACITY = 0.34

/** Open, slightly flared tube of height 1 centred on y = 0. */
function createRingGeometry(): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(1, 0.8, 1, 18, 1, true)
}

/**
 * Low-alpha sand: spiral streaks around each ring (they spin with the instance),
 * soft top/bottom edges, and a per-ring `aFade` (dense near the ground, thinning
 * towards the top).
 */
function createDustMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    color: DUST_COLOR,
    transparent: true,
    opacity: DUST_OPACITY,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  patchShader(material, 'desert-dust-devil', {}, {
    common: 'attribute float aFade;\nvarying vec3 vDust;',
    begin_vertex: 'vDust = vec3(uv, aFade);',
  }, {
    common: 'varying vec3 vDust;',
    alphamap_fragment: /* glsl */ `        float spiral = 0.55 + 0.45 * sin(vDust.x * 18.85 + vDust.y * 5.0);
        diffuseColor.a *= vDust.z * spiral * sin(3.14159 * vDust.y);`,
  })
  return material
}

const foot = { x: 0, z: 0 }
const matrix = new THREE.Matrix4()
const scale = new THREE.Vector3()

/** All dust devils in one instanced mesh, every ring placed in one useFrame. */
export default function DustDevils({ devils, groundFn }: { devils: readonly DustDevil[]; groundFn: HeightFunction }) {
  const count = devils.length * RINGS
  const geometry = useMemo(() => {
    const geo = createRingGeometry()
    const fade = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const u = ((i % RINGS) + 0.5) / RINGS
      fade[i] = Math.min(1, u * 4) * (1 - u * 0.6)
    }
    geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(fade, 1))
    return geo
  }, [count])
  const material = useMemo(createDustMaterial, [])
  const meshRef = useRef<THREE.InstancedMesh>(null)

  useDispose(geometry, material)

  useFrame(({ clock }) => {
    const mesh = meshRef.current!
    const t = sceneSeconds(clock.elapsedTime)
    for (let d = 0; d < devils.length; d++) {
      const devil = devils[d]
      dustDevilCenter(devil, t, foot)
      const ground = groundFn(foot.x, foot.z)
      const segment = devil.height / RINGS
      // The column leans and snakes: the higher the ring, the further it swings.
      const sway = t * 0.7 + devil.phase
      for (let k = 0; k < RINGS; k++) {
        const u = k / (RINGS - 1)
        const bend = Math.pow(u, 1.5) * devil.height * 0.16
        const wobble = sway + u * 2.2
        const r = devil.radius * (0.2 + 0.8 * Math.pow(u, 1.3))
        scale.set(r, segment * 1.3, r)
        matrix.makeRotationY(devil.spin * t + k * 0.5).scale(scale)
        matrix.setPosition(foot.x + Math.cos(wobble) * bend, ground + (k + 0.5) * segment, foot.z + Math.sin(wobble * 0.8) * bend)
        mesh.setMatrixAt(d * RINGS + k, matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={meshRef} args={[geometry, material, count]} frustumCulled={false} />
}
