import type { EnemyProps } from './EnemyBase'
import FlapBird from './FlapBird'
import { SKUA_EYES_GEO, SKUA_GEO } from './SharedEnemyAssets'
import { SKUA_FLEE } from './slipAway.hot'

/** An Antarctic skua (docs/art/ENEMIES.md, #1060): the crow's flight on a brown gull with pale wing flashes; one left too long once seen flies off (`SKUA_FLEE`). */
export default function Skua(props: EnemyProps) {
  return <FlapBird {...props} flee={SKUA_FLEE} body={SKUA_GEO} eyes={SKUA_EYES_GEO} />
}
