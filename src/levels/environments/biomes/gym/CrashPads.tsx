import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { sfx } from '@/audio/sfx'
import { useGameStore } from '@/store/useGameStore'
import { PAD, PADS, PAD_OPENED, PAD_YAW, padOpen } from './crashPads'
import { GYM_SCALE } from './scale'
import { useDispose } from '../../shared/useDispose'
import { feedbackSeconds } from '@/testing/e2eState'

const W = PAD.w * GYM_SCALE
const H = PAD.h * GYM_SCALE
/** The buckle on the strap across the pad's free end, where the shot goes, and how far round it a hit counts. */
const BUCKLE = { size: 0.3 * GYM_SCALE, hitRadius: 0.6 * GYM_SCALE } as const
/** Its paint: the pads in the benches' blue and red, the buckle a bright fairground yellow. */
const COLOURS = ['#2f5fc4', '#c8302a'] as const

/**
 * Level 6's crash pads (#1394, `crashPads.ts`): each folded in half on the pit's mats, its top half hinged at the fold,
 * a buckle on its free end. Shot, the buckle lets go and the top half springs over onto the mats, and the rats on it fly
 * (`PAD_OPENED`, read by its rats through `CRASH_PADS`). Shut again each run.
 */
export default function CrashPads() {
  const runId = useGameStore((s) => s.runId)
  const assets = useMemo(
    () => ({
      half: new THREE.BoxGeometry(W, H / 2, PAD.d * GYM_SCALE),
      buckle: new THREE.BoxGeometry(BUCKLE.size / 3, BUCKLE.size, BUCKLE.size),
      pads: COLOURS.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 })),
      brass: new THREE.MeshStandardMaterial({ color: '#ffd23a', emissive: '#ffb000', emissiveIntensity: 0.8 }),
    }),
    [],
  )
  useDispose(assets)
  const hinges = useRef<(THREE.Group | null)[]>([])
  const buckles = useRef<(THREE.Mesh | null)[]>([])
  const ages = useRef(PADS.map(() => -1)).current

  useEffect(() => {
    PADS.forEach((c, i) => {
      PAD_OPENED[i] = false
      ages[i] = -1
      const buckle = new THREE.Vector3(c.x - (W / 2) * Math.cos(PAD_YAW), c.y + H / 2, c.z + (W / 2) * Math.sin(PAD_YAW))
      const id = `crash-pad-${i}`
      registerCollisionTarget({
        id,
        kind: 'prop',
        drawnBy: () => buckles.current[i],
        getPosition: () => buckle,
        radiusSq: BUCKLE.hitRadius ** 2,
        onHit: () => {
          unregisterCollisionTarget(id)
          PAD_OPENED[i] = true
          ages[i] = 0
          sfx().striker(0.4, null)
          return true
        },
      })
    })
    return () => PADS.forEach((_, i) => unregisterCollisionTarget(`crash-pad-${i}`))
  }, [ages, runId])

  useFrame((_, delta) => {
    const { phase, timeScale } = useGameStore.getState()
    for (let i = 0; i < ages.length; i++) {
      if (ages[i] >= 0 && phase === 'playing') ages[i] += feedbackSeconds(delta) * timeScale
      const hinge = hinges.current[i]
      if (hinge) hinge.rotation.z = -Math.PI * padOpen(ages[i])
    }
  })

  return PADS.map((c, i) => (
    <group key={i} position={[c.x, c.y, c.z]} rotation-y={PAD_YAW}>
      <mesh geometry={assets.half} material={assets.pads[i % 2]} position-y={H / 4} />
      <group ref={(g) => void (hinges.current[i] = g)} position={[W / 2, H / 2, 0]}>
        <mesh geometry={assets.half} material={assets.pads[i % 2]} position={[-W / 2, H / 4 + 0.5, 0]} />
        <mesh ref={(m) => void (buckles.current[i] = m)} geometry={assets.buckle} material={assets.brass} position={[-W, 0, 0]} />
      </group>
    </group>
  ))
}
