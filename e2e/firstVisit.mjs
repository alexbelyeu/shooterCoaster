/** A first visit's stages in order (#2236): `key` is its ms from navigation, in a visit's times and in budgets.json `firstVisit.<viewport>`. */
export const FIRST_VISIT_STAGES = [
  { key: 'titleMs', name: 'title usable' },
  { key: 'rideMs', name: 'ride started' },
  { key: 'killMs', name: 'first kill' },
]

/** `limits` is budgets.json `firstVisit` (`{ desktop: { killMs }, phone: … }`); a stage with no limit there is only reported. */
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

export function firstVisitSummary({ viewport, times, killLevelTime }) {
  const stages = FIRST_VISIT_STAGES.map(({ key, name }) => `${name} ${Number.isFinite(times[key]) ? `${(times[key] / 1000).toFixed(1)} s` : '-'}`)
  return `${viewport}, from the link: ${stages.join(', ')} (${killLevelTime == null ? '-' : `${killLevelTime.toFixed(1)} s`} of level time)`
}
