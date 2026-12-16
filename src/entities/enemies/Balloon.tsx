import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useBalloonFlight } from './useBalloonFlight'
import { useCalledBalloonPoints } from './calledBalloonPoints'
import {
  BALLOON_GEO, BALLOON_STRING_GEO,
  BALLOON_BODY_MATS, BALLOON_STRING_MAT,
} from './SharedEnemyAssets'

/**
 * Realistic balloon: teardrop body (scaled sphere), hanging string, one of the five callable colours, slight specular shine.
 * Sways on the wind and floats up; one left too long slips away (`balloonMotion.hot.ts`), unscored. One hung in a
 * tunnel's tube (`motion.kind === 'hang'`, #1369) only bobs. Its colour is the spawner's (`colour`, `barkerCall.ts`
 * `balloonColour`), so on a level the barker calls (#1367) the draw and the double points agree, and so do its
 * reflections (`mirrorMaze.ts` `enemyColour`).
 */
export default function Balloon(props: EnemyProps) {
  const updatePosition = useBalloonFlight(props)
  const pointsAtHit = useCalledBalloonPoints(props.colour ?? 0, props.scoreValue)
  return (
    <EnemyBase {...props} updatePosition={updatePosition} pointsAtHit={pointsAtHit}>
      <BalloonBody colour={props.colour ?? 0} />
    </EnemyBase>
  )
}

/** Teardrop body and knot, the string hanging below. */
export function BalloonBody({ colour }: { colour: number }) {
  return (
    <group>
      <mesh geometry={BALLOON_GEO} material={BALLOON_BODY_MATS[colour]} />
      <mesh position={[0, -65, 0]} geometry={BALLOON_STRING_GEO} material={BALLOON_STRING_MAT} />
    </group>
  )
}
