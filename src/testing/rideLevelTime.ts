/**
 * The level time a test ride stops on (#1203). `coarse` is the wave probe's (`RUN_SECONDS - timeRemaining`), which
 * moves in whole seconds because `GameTimer` writes `timeRemaining` only when the whole second changes; with the timer
 * held at a fractional stop (level 4's blizzard at 24.7 s) it never reaches it. `exact` is the timer's own elapsed
 * time (`e2eLevelTime`), which is not reset between levels, so it counts only while it lies in the coarse second.
 * Null until this level's spawner reports.
 */
export function rideLevelTime(coarse: number | null | undefined, exact: number): number | null {
  if (coarse == null) return null
  return exact >= coarse && exact < coarse + 1 ? exact : coarse
}
