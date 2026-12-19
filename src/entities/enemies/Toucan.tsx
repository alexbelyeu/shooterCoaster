import { useCallback, useContext, useEffect, useState } from 'react'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import FlapBird from './FlapBird'
import { HatchedSpider } from './TempleSpider'
import { TOUCAN_EYES_GEO, TOUCAN_GEO } from './birdEnemyAssets'
import { CLUTCH_GEO, TEMPLE_SPIDER_MAT } from './jungleEnemyAssets'
import { TOUCAN_FLEE } from './slipAway.hot'
import { CLUTCH, CLUTCH_STAGE, newCarry, type Carry } from './toucanCarry'
import { CARRY, CLUTCH_MOVE, clutchStep, shootCarrier, shootClutch, steerCarrier } from './toucanCarry.hot'
import { useEnemyRandom } from './enemyRandom'
import { splitEnemy, type EnemySplit } from '@/entities/spawning/joinEnemy'
import { ENEMY_RADII } from '@/entities/spawning/enemyRadii'
import { SCORE_VALUES } from '@/levels/scoring'
import { TrackTableContext } from '@/track/TrackTableContext'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'

/** The clutch's drawn size: `CLUTCH_GEO`'s thread reaches up `CARRY.hang` to the beak. */
const CLUTCH_SCALE = 7
const DROPPED = { points: CLUTCH.dropped, label: CLUTCH.droppedLabel }
const BURST = { points: CLUTCH.burst, label: CLUTCH.burstLabel }
const carrying = (c: Carry) => c.stage === CLUTCH_STAGE.held

/** A jungle toucan (docs/art/ENEMIES.md, #870): the crow's flight under a big orange bill; one left too long once seen flies off (`TOUCAN_FLEE`, #1059). */
export default function Toucan(props: EnemyProps) {
  if (props.carries) return <CarryingToucan {...props} />
  return <FlapBird {...props} flee={TOUCAN_FLEE} body={TOUCAN_GEO} eyes={TOUCAN_EYES_GEO} />
}

/**
 * A toucan with a spider clutch in its beak (#1612, carries-another, `toucanCarry.hot.ts`): it flies a run across the
 * view and drops the clutch on the rails ahead, where it hatches `CLUTCH.swarm` temple spiders. The clutch and its
 * spiders are mounted with it (no allocation at the drop): the clutch counts in at once, the spiders as they hatch.
 * Shot while it carries, it pays Dropped! and the clutch falls away unhatched.
 */
function CarryingToucan(props: EnemyProps) {
  const side = useEnemyRandom(`${props.id}:clutch`, (rng) => (rng() < 0.5 ? -1 : 1))
  const [carry] = useState(() => newCarry(side))
  const [swarm] = useState((): EnemySplit => ({
    type: 'templeSpider',
    ids: Array.from({ length: CLUTCH.swarm }, (_, i) => `${props.id}-spider${i}`),
  }))
  const table = useContext(TrackTableContext)
  const steer = useCallback(
    (position: THREE.Vector3, delta: number) =>
      steerCarrier(carry, table, table ? distanceAtT(table, rideProgress()) : 0, position, delta) ? carry.heading : null,
    [carry, table],
  )
  const killBonus = useCallback(() => (carrying(carry) ? DROPPED : null), [carry])
  const onHit = useCallback(() => { shootCarrier(carry) }, [carry])

  return (
    <>
      <FlapBird {...props} flee={TOUCAN_FLEE} body={TOUCAN_GEO} eyes={TOUCAN_EYES_GEO} steer={steer} killBonus={killBonus} onHit={onHit} />
      <Clutch bird={props} carry={carry} swarm={swarm} />
      {swarm.ids.map((id, i) => (
        <HatchedSpider key={id} id={id} index={i} carry={carry} onKill={props.onKill} onEscape={props.onEscape} />
      ))}
    </>
  )
}

/**
 * The clutch: hung under the bird (it flies in under it on the bird's entry, shifted down), a target in the beak and
 * falling; it hatches its swarm where it lands. Burst in the air, it pays `CLUTCH.burst` over a spider's points.
 */
function Clutch({ bird, carry, swarm }: { bird: EnemyProps; carry: Carry; swarm: EnemySplit }) {
  const id = `${bird.id}-clutch`
  const [hung] = useState(() => ({
    at: bird.spawnPosition.clone().setY(bird.spawnPosition.y - CARRY.hang),
    entry: bird.entry && { ...bird.entry, from: { ...bird.entry.from, y: bird.entry.from.y - CARRY.hang } },
  }))
  // It counts in with its bird, like a wave's own.
  useEffect(() => splitEnemy({ type: 'templeSpider', ids: [id] }), [id])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _at: THREE.Vector3, time: number, delta: number) => {
      const move = clutchStep(carry, delta, mesh.position)
      if (move === CLUTCH_MOVE.hatched) {
        splitEnemy(swarm)
        return 'escaped'
      }
      if (move === CLUTCH_MOVE.gone) return 'escaped'
      // Swinging on its thread; tumbling once let fall.
      mesh.rotation.z = move === CLUTCH_MOVE.away ? mesh.rotation.z + delta * 6 : Math.sin(time * 3.1) * 0.18
      mesh.rotation.y += delta * 0.7
      if (move === CLUTCH_MOVE.away) return 'doomed'
    },
    [carry, swarm],
  )
  // Shot in the same frame as its bird it scores only its own points: never more than the burst or the swarm.
  const killBonus = useCallback(() => (carry.stage === CLUTCH_STAGE.held || carry.stage === CLUTCH_STAGE.falling ? BURST : null), [carry])
  const onHit = useCallback(() => {
    if (carry.stage === CLUTCH_STAGE.held || carry.stage === CLUTCH_STAGE.falling) shootClutch(carry)
  }, [carry])

  return (
    <EnemyBase
      id={id}
      type="templeSpider"
      spawnPosition={hung.at}
      entry={hung.entry}
      after={bird.after}
      scoreValue={SCORE_VALUES.templeSpider}
      radius={ENEMY_RADII.templeSpider}
      onKill={bird.onKill}
      onEscape={bird.onEscape}
      updatePosition={updatePosition}
      killBonus={killBonus}
      onHit={onHit}
    >
      <group scale={CLUTCH_SCALE}>
        <mesh geometry={CLUTCH_GEO} material={TEMPLE_SPIDER_MAT} />
      </group>
    </EnemyBase>
  )
}
