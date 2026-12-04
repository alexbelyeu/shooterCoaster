/**
 * The track's breakable spans (#1498): a `jumpGap` with `breakable` has rails over its gap until something breaks them
 * (level 9's Storm Roc drops a rock on one). `TrackMesh` lists the spans of the track on show and hides a span's rails
 * once it is broken; the car flies the same arc either way. Reset each run.
 */
export interface BreakableSpan {
  /** Arc shares of the lap (`RideMechanic` `from` / `to`). */
  from: number
  to: number
  broken: boolean
}

const spans: BreakableSpan[] = []

/** The track on show's breakable spans, in ride order, all whole. */
export function setBreakableSpans(list: readonly { from: number; to: number }[]): void {
  spans.length = 0
  // eslint-disable-next-line sc/no-hot-path-alloc -- once per track mount, not per frame
  for (const s of list) spans.push({ from: s.from, to: s.to, broken: false })
}

/** Every span whole again: a new run. */
export function mendBreakableSpans(): void {
  for (const s of spans) s.broken = false
}

export function breakableSpansOnShow(): readonly BreakableSpan[] {
  return spans
}

/** Breaks the span under track parameter `t`, if there is one; whether one broke. */
export function breakSpanAt(t: number): boolean {
  for (const s of spans) {
    if (t >= s.from && t <= s.to && !s.broken) {
      s.broken = true
      return true
    }
  }
  return false
}
