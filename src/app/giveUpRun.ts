import { eventBus } from '@/core/EventBus'
import { isChunkFailure } from '@/core/staleBuild'
import { useGameStore } from '@/store/useGameStore'
import type { BrokenStage } from './analyticsEvents'

/** Bus event for a run that can't go on: `(stage: BrokenStage)`. */
export const RUN_BROKE_EVENT = 'run:broke'

/**
 * Ends a run whose screen, scene or chunk failed: back to the title, or, for a chunk that failed on the loading screen,
 * that screen's board with Try again (#2990). The reason goes out before the phase change, which analytics would
 * otherwise read as the player quitting (#2986).
 */
export function giveUpRun(err: unknown): void {
  const { phase, downloadFailed, setPhase } = useGameStore.getState()
  if (phase === 'title' || downloadFailed) return
  const stage: BrokenStage = isChunkFailure(err) ? 'chunk' : 'error'
  eventBus.emit(RUN_BROKE_EVENT, stage)
  if (stage === 'chunk' && phase === 'loading') useGameStore.setState({ downloadFailed: true })
  else setPhase('title')
}
