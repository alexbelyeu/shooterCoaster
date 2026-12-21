/**
 * A stranger's first visit (#2236), from the link to the first kill, as the smoke's `firstVisit` and `mobileFirstVisit`
 * steps time it: the stages in order and the verdict on a visit's times, pure so `firstVisit.test.ts` pins them.
 */

/** `key` names the stage's ms from navigation in a visit's times and in budgets.json `firstVisit.<viewport>`. */
export const FIRST_VISIT_STAGES = [
  { key: 'titleMs', name: 'title usable' },
  { key: 'rideMs', name: 'ride started' },
  { key: 'killMs', name: 'first kill' },
]

/**
 * What a visit on `viewport` (`desktop` / `phone`) fails for: the first stage it never reached (the later ones can't
 * follow), and each stage over its limit. `limits` is budgets.json `firstVisit` (`{ desktop: { killMs }, phone: … }`);
 * without it, or for a stage with no limit there, the time is only reported.
 */
export function firstVisitProblems(viewport, times, limits) {
  const problems = []
  for (const { key, name } of FIRST_VISIT_STAGES) {
    const ms = times[key]
    if (!Number.isFinite(ms)) return [...problems, `first visit (${viewport}) never reached "${name}"`]
    const limit = limits?.[viewport]?.[key]
    if (ms > limit) problems.push(`first visit (${viewport}): ${name} at ${ms} ms, over its ${limit} ms limit (budgets.json firstVisit.${viewport}.${key})`)
  }
  return problems
}

/** The report's line: each stage's seconds from the link, and the level time of the kill (what the runner's speed doesn't stretch). */
export function firstVisitSummary({ viewport, times, killLevelTime }) {
  const stages = FIRST_VISIT_STAGES.map(({ key, name }) => `${name} ${Number.isFinite(times[key]) ? `${(times[key] / 1000).toFixed(1)} s` : '-'}`)
  return `${viewport}, from the link: ${stages.join(', ')} (${killLevelTime == null ? '-' : `${killLevelTime.toFixed(1)} s`} of level time)`
}
