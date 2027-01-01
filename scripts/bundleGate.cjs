// The merge gate's bundle rule (#3023): two PRs that each fit budgets.json can go over it together, so CI records what a
// PR's build measured and on which main, and automerge.cjs adds what main has grown since before it merges.

/** ci.yml's job that runs check:bundle: its check run carries the record. */
const RECORD_CHECK = 'unit + build'
const RECORD_TITLE = 'Bundle sizes for the merge gate'

/** budgets.json's download ceilings in bytes, under the names a record's sizes use. */
function ceilings(budgets) {
  const kb = {
    total: budgets.jsTotalGzipKB,
    largest: budgets.jsLargestChunkGzipKB,
    startup: budgets.startupJsGzipKB,
    shared: budgets.sharedJsGzipKB,
  }
  for (const [world, budget] of Object.entries(budgets.worldChunkGzipKB ?? {})) {
    if (!world.startsWith('_')) kb[`world-${world}`] = budget
  }
  return Object.fromEntries(Object.entries(kb).map(([key, size]) => [key, size * 1024]))
}

/** The main a build stands on, from its raw commit: a PR's CI builds GitHub's merge commit, whose first parent is main. */
function mainOf(commit, head) {
  const parents = [...commit.split('\n\n')[0].matchAll(/^parent ([0-9a-f]{40})$/gm)].map((m) => m[1])
  return parents.length > 1 ? parents[0] : head
}

/** A workflow command, which GitHub keeps as an annotation of the job's check run: the gate reads it with `checks: read`. */
const recordLine = (record) => `::notice title=${RECORD_TITLE}::${JSON.stringify(record)}`

const isSizes = (o) => Boolean(o) && typeof o === 'object' && Object.values(o).length > 0 && Object.values(o).every(Number.isFinite)

/** `{ main, sizes, ceilings }` in bytes, or null when it is missing or malformed. */
function readRecord(annotations) {
  const note = annotations.find((a) => a.title === RECORD_TITLE)
  try {
    const record = JSON.parse(note.message)
    return typeof record.main === 'string' && isSizes(record.sizes) && isSizes(record.ceilings) ? record : null
  } catch {
    return null
  }
}

/**
 * What main measures at a commit, as `async (sha) => sizes | null` (`commits` newest first). Merges come faster than CI runs
 * on main, so a commit CI didn't build (`builtOn`) is the one before it plus what its PR (`mergedAs`) added to its own main.
 */
function mainSizer(commits, { builtOn, mergedAs }) {
  const index = new Map(commits.map((c, i) => [c.sha, i]))
  const known = new Map()
  const sizesAt = (sha) => {
    if (!known.has(sha)) known.set(sha, measure(index.get(sha)))
    return known.get(sha)
  }
  const measure = async (i) => {
    if (i === undefined) return null
    const own = await builtOn(commits[i])
    if (own?.main === commits[i].sha) return own.sizes
    const before = await sizesAt(commits[i + 1]?.sha)
    const pr = before && await mergedAs(commits[i])
    if (!pr || !(index.get(pr.main) > i)) return before
    const from = await sizesAt(pr.main)
    return from ? plusGrowth(before, from, pr.sizes) : before
  }
  return sizesAt
}

function plusGrowth(sizes, from, to) {
  const keys = new Set([...Object.keys(sizes), ...Object.keys(to)])
  return Object.fromEntries([...keys].map((k) => [k, (sizes[k] ?? 0) + (to[k] ?? 0) - (from[k] ?? 0)]))
}

/**
 * Bytes an estimate may be short by, as gzip sizes don't add up exactly: at most 95 B on the total over the 75
 * merges of 23-29 Dec 2026 where both the PR and main had grown.
 */
const MARGIN = 100

/**
 * Bytes a chunk's gzip size moves with no change of its own: other chunks' hashed names are in it. At most 5 B between the
 * builds of `main` on 31 Dec 2026 - 1 Jan 2027, and the estimate is out by two such moves (#3312 was 6 B short, #3314).
 */
const WOBBLE = 10

/**
 * The budgets a PR would break on today's main; `then` / `now`: main when the PR's CI built on it, and today. One already
 * over on main doesn't hold a PR that grows it by up to MARGIN: other chunks' hashed names alone move a gzip size.
 */
function overBudget(pr, then, now) {
  const over = []
  const moved = Object.keys(now.sizes).some((key) => now.sizes[key] !== then.sizes[key])
  for (const [key, measured] of Object.entries(pr.sizes)) {
    const added = measured - (then.sizes[key] ?? 0)
    const grown = (now.sizes[key] ?? 0) - (then.sizes[key] ?? 0)
    const ceiling = pr.ceilings[key] === then.ceilings[key] ? now.ceilings[key] : pr.ceilings[key]
    const size = measured + grown
    const blameless = now.sizes[key] > ceiling ? MARGIN : 0
    const margin = Math.max(moved && added > WOBBLE ? WOBBLE : 0, Math.min(MARGIN, added, grown))
    if (added > blameless && size + margin > ceiling) over.push({ key, size, ceiling, added, grown, margin })
  }
  return over
}

const kb = (bytes) => (bytes / 1024).toFixed(2)
const NAMES = { total: 'total JS', largest: 'the largest chunk', startup: 'startup JS', shared: 'shared JS' }

const overLine = ({ key, size, ceiling, added, grown, margin }) =>
  `${NAMES[key] ?? `\`${key}\``}: about ${kb(size)} KB gz, budget ${kb(ceiling)} KB${size > ceiling ? '' : `, inside the ${margin}-byte margin`} (this PR adds ${kb(added)} KB; \`main\` changed by ${kb(grown)} KB since this PR's CI run)`

module.exports = { RECORD_CHECK, MARGIN, WOBBLE, ceilings, mainOf, recordLine, readRecord, mainSizer, overBudget, overLine }
