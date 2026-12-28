import { eventBus } from '@/core/EventBus'
import { isChunkFailure } from '@/core/staleBuild'
import { useGameStore } from '@/store/useGameStore'
import type { BrokenStage } from './analyticsEvents'

/** Bus event for a run that can't go on: `(stage: BrokenStage)`. */
export const RUN_BROKE_EVENT = 'run:broke'

/**
 * Back to the title when a screen, the scene or a chunk the run needs failed. The reason goes out before the phase
 * change, which analytics would otherwise read as the player quitting (#2986).
 */
export function giveUpRun(err: unknown): void {
  const { phase, setPhase } = useGameStore.getState()
  if (phase === 'title') return
  const stage: BrokenStage = isChunkFailure(err) ? 'chunk' : 'error'
  eventBus.emit(RUN_BROKE_EVENT, stage)
  setPhase('title')
}
