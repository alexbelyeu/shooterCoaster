/** A first visit's stages in order (#2236): `key` is its ms from navigation, in a visit's times and in budgets.json `firstVisit.<viewport>`. */
export const FIRST_VISIT_STAGES = [
  { key: 'titleMs', name: 'title usable' },
  { key: 'rideMs', name: 'ride started' },
  { key: 'killMs', name: 'first kill' },
]

/**
 * Shader programs a first ride may still link behind its loading screen once the title has built the shared ones (#2558):
 * 38 when set, 60 before. A few over for a feature's own; more means programs level 1 can't draw, or a near-twin.
 */
export const MAX_FIRST_RIDE_PROGRAMS = 42

/** `linked` counts `linkProgram` calls from PLAY to the end of the warm-up, null when either was never reached. */
export function firstRideProgramProblems(linked, max = MAX_FIRST_RIDE_PROGRAMS) {
  if (linked === null) return ["the title's shared programs or level 1's warm-up never finished"]
  return linked > max ? [`${linked} shader programs linked between PLAY and the ride, over ${max} (e2e/firstVisit.mjs MAX_FIRST_RIDE_PROGRAMS)`] : []
}

/** The wait between PLAY and the ride (#2295): each part runs from its phase to the next one's, the countdown to the ride's first frame. */
const RIDE_PARTS = [
  { key: 'loadingMs', name: 'loading', phase: 'loading' },
  { key: 'tourMs', name: 'intro tour', phase: 'intro' },
  { key: 'countdownMs', name: 'countdown', phase: 'countdown' },
]

/** `runLog` is the test hook's phase changes (`{ ms, phase }`, ms from navigation); a part that never began or never ended is null. */
export function firstVisitParts(runLog, rideMs) {
  const at = (phase) => runLog.find((e) => e.phase === phase)?.ms
  return Object.fromEntries(RIDE_PARTS.map(({ key, phase }, i) => {
    const next = RIDE_PARTS[i + 1]
    const from = at(phase)
    const to = next ? at(next.phase) : rideMs
    return [key, Number.isFinite(from) && Number.isFinite(to) ? to - from : null]
  }))
}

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

const seconds = (ms) => (Number.isFinite(ms) ? `${(ms / 1000).toFixed(1)} s` : '-')

export function firstVisitSummary({ viewport, times, parts, killLevelTime }) {
  const wait = RIDE_PARTS.map(({ key, name }) => `${name} ${seconds(parts[key])}`).join(', ')
  const stages = FIRST_VISIT_STAGES.map(({ key, name }) => `${name} ${seconds(times[key])}${key === 'rideMs' ? ` (${wait})` : ''}`)
  return `${viewport}, from the link: ${stages.join(', ')} (${killLevelTime == null ? '-' : `${killLevelTime.toFixed(1)} s`} of level time)`
}
