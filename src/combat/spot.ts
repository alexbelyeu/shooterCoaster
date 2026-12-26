import type { Spot } from '@/levels/spotted'
import { countsForCampaign, useGameStore } from '@/store/useGameStore'

/** A sight or champion shot (#2656, `levels/spotted.ts`): the first time on its world it is saved at once, and is one of the run's feats for the results to tell. */
export function spot(id: Spot): void {
  const { currentLevel, runMode, savedMedals, saveMedals, addFeat } = useGameStore.getState()
  if (!currentLevel || !countsForCampaign(runMode) || savedMedals[currentLevel]?.includes(id)) return
  saveMedals(currentLevel, [id])
  addFeat(id)
}
