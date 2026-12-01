import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase from './EnemyBase'
import { useGameStore } from '@/store/useGameStore'
import { sfx } from '@/audio/sfx'
import { GOLDEN_TARGET_DEATH_STYLE } from '@/effects/deathStyles'
import { GOLDEN_TARGET } from '@/levels/scoring'
import { BULLSEYE_RINGS, GLINT_COLOR, GOLDEN_TARGET_HIT_RADIUS, GOLDEN_TARGET_ID, bullseyeTriangles } from './goldenTarget'

const NO_KILL = () => {}
/** The hit wins the world's Hidden Gold (#1304) and rings the results' third-star bell over the burst's pop. */
const onHit = () => {
  useGameStore.getState().hitGoldenTarget()
  sfx().starChime(2)
}

/** One mesh: the face's rings and the glint behind them, unlit gold, its colours per vertex. */
function buildBullseye(): THREE.BufferGeometry {
  const { positions, colors } = bullseyeTriangles()
  const palette = [...BULLSEYE_RINGS.map((r) => r.color), GLINT_COLOR].map((c) => new THREE.Color(c))
  const rgb = new Float32Array(colors.length * 3)
  colors.forEach((c, i) => palette[c].toArray(rgb, i * 3))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
  geometry.computeBoundingSphere()
  return geometry
}

/**
 * Every world's hidden golden target (#1304): a gold bullseye out for the whole ride at its world's spot
 * (`LevelRide.goldenTarget`), turned to face the rider, its glint turning and twinkling. Shot like an enemy (EnemyBase):
 * a bonus outside `maxScore` (`GOLDEN_TARGET`), a gold burst, and the world's Hidden Gold medal.
 */
export default function GoldenTarget({ position }: { position: THREE.Vector3 }) {
  const camera = useThree((s) => s.camera)
  const face = useRef<THREE.Mesh>(null)
  const geometry = useMemo(buildBullseye, [])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }), [])
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])

  const updatePosition = useCallback(
    (group: THREE.Object3D, _spawn: THREE.Vector3, time: number) => {
      group.lookAt(camera.position)
      if (!face.current) return
      face.current.rotation.z = time * 0.8
      face.current.scale.setScalar(1 + 0.08 * Math.sin(time * 6))
    },
    [camera],
  )

  return (
    <EnemyBase
      id={GOLDEN_TARGET_ID}
      type="balloon"
      spawnPosition={position}
      scoreValue={GOLDEN_TARGET.score}
      radius={GOLDEN_TARGET_HIT_RADIUS}
      onKill={NO_KILL}
      updatePosition={updatePosition}
      onHit={onHit}
      deathStyle={GOLDEN_TARGET_DEATH_STYLE}
    >
      <mesh ref={face} geometry={geometry} material={material} />
    </EnemyBase>
  )
}
