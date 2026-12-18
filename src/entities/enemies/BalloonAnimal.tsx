import { useCallback, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { BalloonBody } from './balloonBody'
import { useBalloonFlight } from './useBalloonFlight'
import { useCalledBalloonPoints } from './calledBalloonPoints'
import { useEnemyRandom } from './enemyRandom'
import { BALLOON_SPLIT } from '@/levels/balloonSplit'
import { bunchBonus } from './balloonBunch'
import { LOOSE_FLIGHT, looseEscaped, loosePosition } from './balloonSplit.hot'
import { BALLOON_BODY_MATS } from './SharedEnemyAssets'
import { BALLOON_ANIMAL_GEO } from './parkEnemyAssets'
import { splitEnemy, type EnemySplit } from '@/entities/spawning/joinEnemy'
import { SCORE_VALUES } from '@/levels/scoring'
import { ENEMY_RADII } from '@/entities/spawning/enemyRadii'

/** One animal's loose balloons: where it popped, and how the bunch is doing. */
interface Bunch {
  /** Set once from the animal's flight, read at the pop. */
  body: THREE.Object3D | null
  origin: THREE.Vector3
  /** Level unit vector across the rider's view at the pop: the bunch bursts out along it. */
  side: THREE.Vector3
  popped: boolean
  /** It got away unpopped: its balloons never show. */
  gone: boolean
  caught: number
  heading: number
  split: EnemySplit
}

/**
 * Level 1's balloon animal (#1608, splits-on-kill): a twisted-balloon dog in one of the callable colours that rides the
 * wind like a balloon, turned side-on to the rider so it reads as a dog. Popped, it lets go of three small balloons of
 * its colour, mounted with it (no allocation at the kill), which scatter up and away (`balloonSplit.hot.ts`) and are
 * ordinary balloon targets for `LOOSE_FLIGHT.seconds`; the shot that catches the last of the three earns BUNCH!
 * They join the spawner's count as they show (`splitEnemy`), so one that got away unpopped leaves nothing to clear.
 */
export default function BalloonAnimal(props: EnemyProps) {
  const colour = props.colour ?? 0
  const heading = useEnemyRandom(`${props.id}:bunch`, (rng) => rng() * Math.PI * 2)
  const [bunch] = useState((): Bunch => ({
    body: null,
    origin: new THREE.Vector3(),
    side: new THREE.Vector3(1, 0, 0),
    popped: false,
    gone: false,
    caught: 0,
    heading,
    split: { type: 'balloon', ids: Array.from({ length: BALLOON_SPLIT.loose }, (_, i) => `${props.id}-loose${i}`) },
  }))
  const camera = useThree((s) => s.camera)
  const onAway = useCallback(() => { bunch.gone = true }, [bunch])
  const fly = useBalloonFlight(props, onAway)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      bunch.body = mesh
      if (fly(mesh, spawnPos, time) === 'escaped') return 'escaped'
      // Side-on to the rider, rocking on the wind.
      const dog = mesh.children[0]
      dog.rotation.y = Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z) + Math.sin(time * 0.9 + bunch.heading) * 0.25
      dog.rotation.z = Math.sin(time * 1.4 + bunch.heading) * 0.1
    },
    [fly, camera, bunch],
  )

  const onHit = useCallback(() => {
    const { origin } = bunch
    origin.copy(bunch.body?.position ?? props.spawnPosition)
    bunch.side.set(camera.position.z - origin.z, 0, origin.x - camera.position.x).normalize()
    bunch.popped = true
    splitEnemy(bunch.split)
  }, [bunch, camera, props.spawnPosition])

  return (
    <>
      <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit}>
        <mesh geometry={BALLOON_ANIMAL_GEO} material={BALLOON_BODY_MATS[colour]} />
      </EnemyBase>
      {bunch.split.ids.map((id, i) => (
        <LooseBalloon key={id} id={id} index={i} bunch={bunch} colour={colour} onKill={props.onKill} onEscape={props.onEscape} />
      ))}
    </>
  )
}

interface LooseBalloonProps {
  id: string
  index: number
  bunch: Bunch
  colour: number
  onKill: EnemyProps['onKill']
  onEscape: EnemyProps['onEscape']
}

/** One of a popped animal's balloons: hidden until the pop, then off on its heading; a balloon kill while it is in view. */
function LooseBalloon({ id, index, bunch, colour, onKill, onEscape }: LooseBalloonProps) {
  const [clock] = useState(() => ({ at: -1 }))
  const release = useCallback((): 'wait' | 'go' | 'gone' => (bunch.gone ? 'gone' : bunch.popped ? 'go' : 'wait'), [bunch])
  const updatePosition = useCallback(
    (mesh: THREE.Object3D, origin: THREE.Vector3, time: number) => {
      if (clock.at < 0) clock.at = time
      const age = time - clock.at
      if (looseEscaped(age)) return 'escaped'
      loosePosition(mesh.position, origin, bunch.side, index, bunch.heading, age)
    },
    [clock, index, bunch],
  )
  const killBonus = useCallback(() => bunchBonus(++bunch.caught), [bunch])
  const pointsAtHit = useCalledBalloonPoints(colour, SCORE_VALUES.balloon)
  return (
    <EnemyBase
      id={id}
      type="balloon"
      spawnPosition={bunch.origin}
      scoreValue={SCORE_VALUES.balloon}
      radius={ENEMY_RADII.balloon}
      scale={LOOSE_FLIGHT.scale}
      colour={colour}
      onKill={onKill}
      onEscape={onEscape}
      release={release}
      updatePosition={updatePosition}
      killBonus={killBonus}
      pointsAtHit={pointsAtHit}
    >
      <BalloonBody id={id} material={BALLOON_BODY_MATS[colour]} />
    </EnemyBase>
  )
}
