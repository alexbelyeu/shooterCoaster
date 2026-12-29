import type { ScorePopupEvent } from './ScorePopups'

/** The run whose names are up, and those it has shown. */
let namesRun = -1
const shown = new Set<string>()

/**
 * A small bonus says its name the first time it pays in run `runId` (each stage of a Grand Tour is one), its points alone after that
 * (#2970): "Shatter!", "Blind!". A trick's call, a prize's or a boss's sign, a penalty and a word without points always read.
 */
export function nameOnce(popup: ScorePopupEvent, runId: number): ScorePopupEvent {
  const name = popup.call ?? popup.label
  if (!name || popup.trick || popup.big || popup.score <= 0) return popup
  if (runId !== namesRun) {
    namesRun = runId
    shown.clear()
  }
  if (shown.has(name)) return { ...popup, call: undefined, label: undefined }
  shown.add(name)
  return popup
}
