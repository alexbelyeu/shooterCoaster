/**
 * Programs compiled since `before` that a level's warm-up didn't (`warmup`, its count when it finished; null while
 * a level scene loads, whose own compiles aren't counted). Above the warm-up's count only: its last compiles can
 * land in the sample after it finished. The one rule for `?perf=1` and the smoke (#541), in a file of its own:
 * while the smoke's hook took it from `hitchLog.ts`, the whole recorder sat in a chunk every level loads (#3214).
 */
export function programsAfterWarmup(programs: number, before: number, warmup: number | null): number {
  return warmup === null ? 0 : Math.max(0, programs - Math.max(before, warmup))
}
