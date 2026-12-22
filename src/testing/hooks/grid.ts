/** Level 7's Grid Down (#1406). */
import { e2eGrid } from '../e2eState'
import { litShare } from '../litShare'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 7's Grid Down (#1406): null unless mounted; the share of the city lit, the run's light's darkness, the arc's flash, relit after the boss. */
    grid: () => (Omit<typeof e2eGrid, 'city'> & { litShare: number }) | null
  }
}

export default defineHook({
  install: () => ({
    grid: () => {
      const { city, ...rest } = e2eGrid
      return city && { litShare: litShare(city), ...rest }
    },
  }),
})
