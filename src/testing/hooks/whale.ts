/** Free the Whale (#1380). */
import { useGameStore } from '@/store/useGameStore'
import { e2eWhale } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * Level 3's netted whale: null unless mounted; its floats shot and whether that freed it (the floats are props `sight()`
     * counts), and its ram on the Kraken under the sea (#1486): `rammed` once it lands, `ramHeld` while the eye is held open.
     */
    whaleRescue: () => { shot: number; floats: number; freed: boolean; rammed: boolean; ramHeld: boolean } | null
    /** Frees the whale for this run as its fourth float would (the store's `whaleFreed`), so the Kraken's ram comes. */
    freeWhale: () => void

  }
}

export default defineHook({
  install: () => ({
    whaleRescue: () => (e2eWhale.mounted ? { shot: e2eWhale.shot, floats: e2eWhale.floats, freed: e2eWhale.freed, rammed: e2eWhale.rammed, ramHeld: e2eWhale.ramHeld } : null),
    freeWhale: () => useGameStore.getState().freeWhale(),
  }),
})
