import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useBalloonFlight } from './useBalloonFlight'
import { useCalledBalloonPoints } from './calledBalloonPoints'
import { BalloonBody, useBalloonSquash } from './balloonBody'
import { BALLOON_BODY_MATS } from './SharedEnemyAssets'

/**
 * A party balloon (brief: docs/art/ENEMIES.md, #1342). Its colour is the spawner's (`barkerCall.ts` `balloonColour`), so
 * on a level the barker calls (#1367) the draw, the double points and its reflections (`mirrorMaze.ts`) agree.
 */
export default function Balloon(props: EnemyProps) {
  const updatePosition = useBalloonFlight(props)
  const pointsAtHit = useCalledBalloonPoints(props.colour ?? 0, props.scoreValue)
  const [squashRef, squash] = useBalloonSquash()
  return (
    <EnemyBase {...props} updatePosition={updatePosition} pointsAtHit={pointsAtHit} onHit={squash}>
      <BalloonBody id={props.id} squashRef={squashRef} material={BALLOON_BODY_MATS[props.colour ?? 0]} />
    </EnemyBase>
  )
}
