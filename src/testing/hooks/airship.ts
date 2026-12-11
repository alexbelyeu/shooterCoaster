/** The airship's moorings (`biomes/sky/airshipRelease.ts`). */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { SHACKLE_ID_PREFIX } from '@/levels/environments/biomes/sky/airshipRelease'
import { e2eMoorings } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 9's Slip the Moorings (#1399): lines cut, release time, crates falling and shot; null off level 9. */
    moorings: () => typeof e2eMoorings | null
    /** Shoot every mooring shackle up now through processHit (no accuracy counted); true when the ship was released. */
    slipMoorings: () => boolean
  }
}

export default defineHook({
  install: () => ({
    moorings: () => (e2eMoorings.mounted ? { ...e2eMoorings } : null),
    slipMoorings: () => {
      for (const t of getCollisionTargets().filter((c) => c.id.startsWith(SHACKLE_ID_PREFIX))) processHit(t, false)
      return e2eMoorings.releasedAt !== null
    },
  }),
})
