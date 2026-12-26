import { getCollisionTargets } from '@/combat/CollisionManager'
import type { WorldTrick } from '@/combat/trickShots'

/** World units between two that stand side by side. */
const BESIDE = 120

/** One frozen beside a statue still standing. */
export const trick: WorldTrick = {
  call: 'Ice Twins!',
  earned: ({ at, freezes }) => {
    if (!freezes) return false
    for (const target of getCollisionTargets()) {
      if (target.kind !== 'statue') continue
      const ice = target.getPosition()
      if (Math.hypot(ice.x - at.x, ice.y - at.y, ice.z - at.z) < BESIDE) return true
    }
    return false
  },
}
