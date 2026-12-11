/** Level 7's Grid Down (#1406). */
import { e2eGrid } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 7's Grid Down (#1406): null unless mounted; the share of the city lit, the run's light's darkness, the arc's flash, relit after the boss. */
    grid: () => Omit<typeof e2eGrid, 'mounted'> | null
  }
}

export default defineHook({
  install: () => ({
    grid: () => {
      if (!e2eGrid.mounted) return null
      const { litShare, dusk, flash, relit, districts } = e2eGrid
      return { litShare, dusk, flash, relit, districts }
    },
  }),
})
