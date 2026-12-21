import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { registerCollisionTarget, unregisterCollisionTarget, type CollisionTarget } from '@/combat/CollisionManager'
import { placeSound, sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { DEATH_STYLES } from '@/effects/deathStyles'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { WHALE_FLOAT, WHALE_FREED } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { e2eWhale, feedbackSeconds, isE2E } from '@/testing/e2eState'
import type { MechanicProps } from '@/levels/levelMechanics'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { createWhaleGeometry } from './seaProps'
import { FLOAT, FLOAT_COUNT, FREED_LABEL, RESCUE_LENGTH, isFreed, rescueSite, type WhaleRescueSpec } from './whaleRescue'
import { SWIM, floatsOpen, rescuePose, type WhaleRescuePose } from './whaleRescue.hot'

const L = RESCUE_LENGTH
/** The net round the body's near side and top, its ends open: a lattice of dull, weathered rope. */
const NET = { radius: 0.19 * L, length: 0.75 * L, from: Math.PI / 2 - 0.3, sweep: Math.PI + 0.9, colour: '#8a937a' } as const
/** The floats' orange, pulsing brighter every ~2 s so they read as something to shoot from the seat. */
const FLOAT_COLOUR = new THREE.Color('#ff8f2a')
const floatId = (i: number) => `whale-float-${i}`
const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()

/**
 * Free the Whale (#1380): the whale hangs in a ghost net beside the glass tunnel, the net's four floats targets (`kind: 'prop'`:
 * the review's player shoots them like anything else; never an enemy). Each scores; the fourth frees it: the net falls away,
 * the whale sings and swims off up toward the light. Missed, it stays netted. The whale itself is scenery: nothing hits it.
 * The floats are targets only while the car is in the glass tunnel (`floatsOpen`): registered as it enters, dropped as it
 * leaves. Reset each run (`runId`).
 */
type FloatTarget = Omit<CollisionTarget, 'hitThisFrame' | 'firstHitThisFrame' | 'hitInFrenzy' | 'windReadThisFrame'>

export default function NettedWhale({ config: spec, track }: MechanicProps<WhaleRescueSpec>) {
  const site = useMemo(() => rescueSite(track, spec), [track, spec])
  const runId = useGameStore((s) => s.runId)
  const assets = useMemo(() => {
    const net = new THREE.CylinderGeometry(NET.radius, NET.radius, NET.length, 14, 6, true, NET.from, NET.sweep).rotateX(Math.PI / 2)
    return {
      whale: createWhaleGeometry(L),
      whaleMaterial: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }),
      net,
      netMaterial: new THREE.MeshBasicMaterial({ color: NET.colour, wireframe: true, transparent: true, opacity: 0.85 }),
      float: new THREE.SphereGeometry(FLOAT.radius, 10, 8),
      floatMaterial: new THREE.MeshBasicMaterial({ color: FLOAT_COLOUR }),
    }
  }, [])
  const whale = useRef<THREE.Group>(null)
  const net = useRef<THREE.Mesh>(null)
  const floats = useRef<THREE.InstancedMesh>(null)
  const state = useMemo(
    () => ({ shot: [] as boolean[], targets: [] as FloatTarget[], stage: 'waiting' as 'waiting' | 'open' | 'closed', freedAge: -1, pose: {} as WhaleRescuePose }),
    [],
  )

  useEffect(
    () => () => {
      for (const key of ['whale', 'net', 'float'] as const) assets[key].dispose()
      assets.whaleMaterial.dispose()
      assets.netMaterial.dispose()
      assets.floatMaterial.dispose()
    },
    [assets],
  )

  useEffect(() => {
    if (!site) return
    state.shot = site.floats.map(() => false)
    state.freedAge = -1
    state.stage = 'waiting'
    const mesh = floats.current
    const positions = site.floats.map((f) => new THREE.Vector3(f.x, f.y, f.z))
    state.targets = positions.map((at, i) => {
      mesh?.setMatrixAt(i, _m.makeTranslation(at))
      const hide = () => {
        mesh?.setMatrixAt(i, _m.makeScale(0, 0, 0))
        if (mesh) mesh.instanceMatrix.needsUpdate = true
      }
      return {
        id: floatId(i),
        kind: 'prop',
        getPosition: () => at,
        radiusSq: FLOAT.hitRadius ** 2,
        onHit: () => {
          if (state.shot[i] || state.stage !== 'open' || !floatsOpen(site, distanceAtT(track, rideProgress()))) return
          state.shot[i] = true
          unregisterCollisionTarget(floatId(i))
          hide()
          const shot = state.shot.filter(Boolean).length
          const freed = isFreed(shot)
          const points = WHALE_FLOAT.score + (freed ? WHALE_FREED.score : 0)
          scoreKill(points)
          emitKill(at, points, DEATH_STYLES.jellyfish, freed ? { label: FREED_LABEL } : undefined)
          if (isE2E) Object.assign(e2eWhale, { shot, freed })
          if (!freed) return
          state.freedAge = 0
          useGameStore.getState().freeWhale()
          _p.set(site.x, site.y, site.z)
          sfx().whaleSong(placeSound(_p))
          eventBus.emit('wave:announce', FREED_LABEL)
        },
      }
    })
    if (mesh) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    if (isE2E) Object.assign(e2eWhale, { mounted: true, shot: 0, floats: FLOAT_COUNT, freed: false, rammed: false, ramHeld: false })
    return () => {
      for (let i = 0; i < FLOAT_COUNT; i++) unregisterCollisionTarget(floatId(i))
      if (isE2E) e2eWhale.mounted = false
    }
  }, [site, track, runId, state])

  useFrame((_, delta) => {
    if (!site || !whale.current) return
    const { phase, timeScale, timeRemaining } = useGameStore.getState()
    if (state.stage !== 'closed') {
      const open = floatsOpen(site, distanceAtT(track, rideProgress()))
      if (state.stage === 'waiting' && open) {
        state.stage = 'open'
        for (let i = 0; i < state.targets.length; i++) registerCollisionTarget(state.targets[i])
      } else if (state.stage === 'open' && !open) {
        state.stage = 'closed'
        for (let i = 0; i < FLOAT_COUNT; i++) unregisterCollisionTarget(floatId(i))
      }
    }
    if (state.freedAge >= 0 && phase === 'playing') state.freedAge += feedbackSeconds(delta) * timeScale
    const pose = rescuePose(site, state.freedAge, timeRemaining, state.pose)
    const w = whale.current
    w.visible = pose.visible
    w.position.set(pose.x, pose.y, pose.z)
    w.rotation.set(-pose.pitch, pose.yaw, pose.roll)
    if (net.current) {
      net.current.visible = state.freedAge < SWIM.netS
      net.current.position.y = site.y - pose.netDrop
    }
    // A swell of glow every ~2 s while the floats wait.
    assets.floatMaterial.color.copy(FLOAT_COLOUR).multiplyScalar(1.2 + 0.9 * Math.max(0, Math.sin(timeRemaining * 3)) ** 8)
  })

  if (!site) return null
  const yaw = Math.atan2(site.dirX, site.dirZ)
  return (
    <>
      <group ref={whale} rotation-order="YXZ">
        <mesh name="netted-whale" geometry={assets.whale} material={assets.whaleMaterial} />
      </group>
      <mesh
        ref={net}
        geometry={assets.net}
        material={assets.netMaterial}
        position={[site.x, site.y, site.z]}
        rotation-y={yaw}
        scale-x={site.side}
      />
      <instancedMesh ref={floats} args={[assets.float, assets.floatMaterial, FLOAT_COUNT]} />
    </>
  )
}
