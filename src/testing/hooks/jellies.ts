/** Charge the Jelly (#1374). */
import { e2eJellies } from '../e2eDefaults'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Charge the Jelly (#1374): this run's charging hits and full-charge pops, and each live charged jelly's charge (1 or 2) by id. Reset with `runTally`. */
    jellies: () => { charges: number; pops: number; left: number; charged: Record<string, number> }
  }
}

export default defineHook({
  install: () => ({
    jellies: () => ({ charges: e2eJellies.charges, pops: e2eJellies.pops, left: e2eJellies.left, charged: Object.fromEntries(e2eJellies.charge) }),
  }),
})
