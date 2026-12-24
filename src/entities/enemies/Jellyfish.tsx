import { useCallback, useRef } from 'react'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { SEA_DIVE, divingY } from './seaDive.hot'
import { JELLY_CHARGE_MATS, JELLY_COLOR_COUNT, JELLY_GEO, JELLY_MATS, JELLY_SWIM } from './oceanEnemyAssets'
import { useSeaDive } from './useSeaDive'
import { funnelY, inPull, spiralAt, type SpiralPoint } from '@/levels/environments/biomes/ocean/maelstrom'
import { MAELSTROM_NOW } from '@/levels/environments/biomes/ocean/maelstromNow'
import { gameTime } from '@/core/gameClock'
import { sfx } from '@/audio/sfx'
import { useGameStore } from '@/store/useGameStore'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { JELLY_CHARGED_DEATH_STYLE } from '@/effects/deathStyles'
import { recordE2EJellyCharge } from '@/testing/e2eState'
import {
  FULL_CHARGE, bellSwell, chargeJelly, chargedDive, createJellyCharge, jellyWorth,
} from '@/levels/jellyCharge'

const BELL_SCALE = 7

/**
 * Translucent jellyfish on the water beside the track: rises until its bell is clear of the surface, bobs there, and sinks
 * away if the rider leaves it too long (`useSeaDive`). On a level that charges them (#1374, `jellyCharge.ts`) a hit swells
 * and brightens it instead of killing it, the third pops it at four times its worth, and one left a second after a hit dives.
 * Once level 3's Maelstrom is open (#1378), one within its pull is taken: it spirals in down the funnel's wall (`spiralAt`)
 * and is swallowed at the eye, a miss.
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
  const swirl = useRef({ caught: false, t0: 0, r0: 0, angle0: 0, y0: 0, at: { r: 0, angle: 0, s: 0 } as SpiralPoint }).current
  const { id, scoreValue } = props

  const absorbHit = useCallback(() => {
    const popped = chargeJelly(jelly, gameTime()) === 'popped'
    recordE2EJellyCharge(id, jelly.charge, popped)
    if (popped) {
      sfx().jellyPop()
      return false
    }
    // A charging hit is a link in the chain (#2073): a jelly takes three shots, so the combo counts each, not only the pop.
    useGameStore.getState().registerChainHit()
    sfx().jellyCharge(jelly.charge)
    if (meshRef.current) meshRef.current.material = JELLY_CHARGE_MATS[jelly.charge][colorIdx]
    return true
  }, [jelly, id, colorIdx])
  const pointsAtHit = useCallback(() => jellyWorth(scoreValue, FULL_CHARGE), [scoreValue])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number, delta: number) => {
      // One placed over the sea (#2413: in the wreck's ribs) floats at that height, and drops into the sea when it dives.
      const top = spawnPos.y + maxY
      const dt = delta * 60
      JELLY_SWIM.value = time
      const sea = MAELSTROM_NOW
      if (!swirl.caught && escapes && sea.radius > 0) {
        const r0 = Math.hypot(mesh.position.x - sea.x, mesh.position.z - sea.z)
        if (inPull(r0, sea.radius)) {
          swirl.caught = true
          swirl.t0 = time
          swirl.r0 = r0
          swirl.angle0 = Math.atan2(mesh.position.z - sea.z, mesh.position.x - sea.x)
          swirl.y0 = mesh.position.y
        }
      }
      if (swirl.caught) {
        const p = spiralAt(swirl.r0, swirl.angle0, time - swirl.t0, swirl.at)
        if (p.s >= 1) return 'escaped' as const
        mesh.position.x = sea.x + Math.cos(p.angle) * p.r
        mesh.position.z = sea.z + Math.sin(p.angle) * p.r
        // From the height it was caught at (still rising, or sinking away) to its bob over the first second.
        const bob = top + Math.sin(time * 1.5 + wobbleOffset) * 2
        const hover = swirl.y0 + (bob - swirl.y0) * Math.min(1, time - swirl.t0)
        mesh.position.y = funnelY(p.r, sea.radius, sea.depth) + hover * (1 - p.s)
      } else {
        const seen = dive(mesh, time)
        // A charged jelly keeps its own clock: it stays while it is shot at, and dives a second after the last hit.
        const sunk = jelly.charge > 0 && escapes ? chargedDive(jelly, time, SEA_DIVE.diveS) : seen
        if (sunk >= 1) return 'escaped' as const

        if (sunk > 0) {
          mesh.position.y = divingY(mesh.position.y, top + Math.sin(time * 1.5 + wobbleOffset) * 2, sunk * (1 + spawnPos.y / SEA_DIVE.depth))
        } else if (mesh.position.y < top) {
          mesh.position.y += riseSpeed * dt
        } else {
          mesh.position.y = top + Math.sin(time * 1.5 + wobbleOffset) * 2
        }

        mesh.position.x += Math.sin(time * 2 + wobbleOffset) * 0.15 * dt
        mesh.position.z += Math.cos(time * 1.5 + wobbleOffset) * 0.1 * dt
      }
      // The bell rocks as it pulses (its tentacles lag in the material's vertex shader, `JELLY_SWIM`); charged, it is bigger and pulses at each hit.
      const body = bodyRef.current
      if (body) {
        body.rotation.x = Math.sin(time * 1.5 + wobbleOffset) * 0.12
        body.rotation.z = Math.cos(time * 1.2 + wobbleOffset) * 0.08
        if (jelly.charge > 0) body.scale.setScalar(BELL_SCALE * bellSwell(jelly, time))
      }
    },
    [riseSpeed, wobbleOffset, maxY, dive, jelly, escapes, swirl],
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
