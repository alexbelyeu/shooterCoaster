import { useGameStore } from '@/store/useGameStore'
import { breakCombo } from './comboRuntime.hot'

/** What is thrown or surges at the rider: a drake's flung lava bomb, a brute's thrown snowman, the Yeti's snowballs, the Magma Titan's surge. */
type HazardKind = 'drake' | 'snowman' | 'snowball' | 'surge'

/** The run (`runId`) each kind last reached the rider in, so a new run needs no reset. */
const metIn: Partial<Record<HazardKind, number>> = {}

/** A hazard reached the rider: the run's first of its `kind` is a warning, each later one breaks the chain (#3091). The caller shows the hit either way. */
export function hazardHit(kind: HazardKind): void {
  const { runId } = useGameStore.getState()
  if (metIn[kind] === runId) breakCombo()
  metIn[kind] = runId
}
