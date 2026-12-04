import { useCallback, useRef } from 'react'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { SEA_DIVE } from './seaDive.hot'
import { JELLY_COLOR_COUNT, JELLY_GEO, JELLY_MATS } from './oceanEnemyAssets'
import { useSeaDive } from './useSeaDive'
import { funnelY, inPull, spiralAt, type SpiralPoint } from '@/levels/environments/biomes/ocean/maelstrom'
import { MAELSTROM_NOW } from '@/levels/environments/biomes/ocean/maelstromNow'

/**
 * Translucent jellyfish on the water beside the track: rises until its bell is clear of the surface, bobs there, and sinks
 * away if the rider leaves it too long (`useSeaDive`). Once level 3's Maelstrom is open (#1378), one within its pull is
 * taken: it spirals in down the funnel's wall (`spiralAt`) and is swallowed at the eye, a miss.
 */
export default function Jellyfish(props: EnemyProps) {
  const { colorIdx, wobbleOffset, riseSpeed, maxY } = useEnemyRandom(props.id, (rng) => ({
    colorIdx: Math.floor(rng() * JELLY_COLOR_COUNT),
    wobbleOffset: rng() * Math.PI * 2,
    riseSpeed: 0.3 + rng() * 0.3,
    maxY: 3 + rng() * 5,
  }))
  const bodyRef = useRef<THREE.Group>(null)
  const escapes = props.onEscape !== undefined
  const dive = useSeaDive('jellyfish', escapes)
  const swirl = useRef({ caught: false, t0: 0, r0: 0, angle0: 0, y0: 0, at: { r: 0, angle: 0, s: 0 } as SpiralPoint }).current

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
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
        const bob = maxY + Math.sin(time * 1.5 + wobbleOffset) * 2
        const hover = swirl.y0 + (bob - swirl.y0) * Math.min(1, time - swirl.t0)
        mesh.position.y = funnelY(p.r, sea.radius, sea.depth) + hover * (1 - p.s)
      } else {
        const sunk = dive(mesh, time)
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
      }
      // The bell rocks, so the tentacles below it sway.
      const body = bodyRef.current
      if (body) {
        body.rotation.x = Math.sin(time * 1.5 + wobbleOffset) * 0.12
        body.rotation.z = Math.cos(time * 1.2 + wobbleOffset) * 0.08
      }
    },
    [riseSpeed, wobbleOffset, maxY, dive, escapes, swirl],
  )

  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group ref={bodyRef} scale={[7, 7, 7]}>
        <mesh geometry={JELLY_GEO} material={JELLY_MATS[colorIdx]} />
      </group>
    </EnemyBase>
  )
}
