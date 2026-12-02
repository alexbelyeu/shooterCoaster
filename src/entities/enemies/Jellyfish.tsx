import { useCallback, useRef } from 'react'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { SEA_DIVE } from './seaDive.hot'
import { JELLY_CHARGE_MATS, JELLY_COLOR_COUNT, JELLY_GEO, JELLY_MATS } from './oceanEnemyAssets'
import { useSeaDive } from './useSeaDive'
import { gameTime } from '@/core/gameClock'
import { sfx } from '@/audio/sfx'
import { useGameStore } from '@/store/useGameStore'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { JELLY_CHARGED_DEATH_STYLE } from '@/effects/deathStyles'
import { recordE2EJellyCharge } from '@/testing/e2eState'
import {
  FULL_CHARGE, bellSwell, chargeJelly, chargedDive, createJellyCharge, jellyWorth,
} from '@/levels/environments/biomes/ocean/jellyCharge'

const BELL_SCALE = 7

/**
 * Translucent jellyfish on the water beside the track: rises until its bell is clear of the surface, bobs there, and sinks
 * away if the rider leaves it too long (`useSeaDive`). On a level that charges them (#1374, `jellyCharge.ts`) a hit swells
 * and brightens it instead of killing it, the third pops it at four times its worth, and one left a second after a hit dives.
 */
export default function Jellyfish(props: EnemyProps) {
  const { colorIdx, wobbleOffset, riseSpeed, maxY } = useEnemyRandom(props.id, (rng) => ({
    colorIdx: Math.floor(rng() * JELLY_COLOR_COUNT),
    wobbleOffset: rng() * Math.PI * 2,
    riseSpeed: 0.3 + rng() * 0.3,
    maxY: 3 + rng() * 5,
  }))
  const bodyRef = useRef<THREE.Group>(null)
  const meshRef = useRef<THREE.Mesh>(null)
  const escapes = props.onEscape !== undefined
  const dive = useSeaDive('jellyfish', escapes)
  const charges = useGameStore((s) => getLevelConfig(s.currentLevel ?? '')?.jellyCharge === true)
  const jelly = useRef(createJellyCharge()).current
  const { id, scoreValue } = props

  const absorbHit = useCallback(() => {
    const popped = chargeJelly(jelly, gameTime()) === 'popped'
    recordE2EJellyCharge(id, jelly.charge, popped)
    if (popped) {
      sfx().jellyPop()
      return false
    }
    sfx().jellyCharge(jelly.charge)
    if (meshRef.current) meshRef.current.material = JELLY_CHARGE_MATS[jelly.charge][colorIdx]
    return true
  }, [jelly, id, colorIdx])
  const pointsAtHit = useCallback(() => jellyWorth(scoreValue, FULL_CHARGE), [scoreValue])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      const seen = dive(mesh, time)
      // A charged jelly keeps its own clock: it stays while it is shot at, and dives a second after the last hit.
      const sunk = jelly.charge > 0 && escapes ? chargedDive(jelly, time, SEA_DIVE.diveS) : seen
      if (sunk >= 1) return 'escaped' as const

      if (sunk > 0) {
        mesh.position.y = maxY + Math.sin(time * 1.5 + wobbleOffset) * 2 - sunk * SEA_DIVE.depth
      } else if (mesh.position.y < maxY) {
        mesh.position.y += riseSpeed * dt
      } else {
        mesh.position.y = maxY + Math.sin(time * 1.5 + wobbleOffset) * 2
      }

      mesh.position.x += Math.sin(time * 2 + wobbleOffset) * 0.15 * dt
      mesh.position.z += Math.cos(time * 1.5 + wobbleOffset) * 0.1 * dt

      // The bell rocks, so the tentacles below it sway; charged, it is bigger and pulses at each hit.
      const body = bodyRef.current
      if (body) {
        body.rotation.x = Math.sin(time * 1.5 + wobbleOffset) * 0.12
        body.rotation.z = Math.cos(time * 1.2 + wobbleOffset) * 0.08
        if (jelly.charge > 0) body.scale.setScalar(BELL_SCALE * bellSwell(jelly, time))
      }
    },
    [riseSpeed, wobbleOffset, maxY, dive, jelly, escapes],
  )

  return (
    <EnemyBase
      {...props}
      updatePosition={updatePosition}
      {...(charges ? { absorbHit, pointsAtHit, deathStyle: JELLY_CHARGED_DEATH_STYLE } : {})}
    >
      <group ref={bodyRef} scale={[BELL_SCALE, BELL_SCALE, BELL_SCALE]}>
        <mesh ref={meshRef} geometry={JELLY_GEO} material={JELLY_MATS[colorIdx]} />
      </group>
    </EnemyBase>
  )
}
