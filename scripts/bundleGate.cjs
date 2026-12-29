// The merge gate's bundle rule (#3023): two PRs that each fit budgets.json can go over it together. CI's
// `Bundle budget` step builds the PR merged with main and records what it measured, and on which main, as a notice
// on its check run (`recordLine`). Before merging, automerge.cjs adds what main has grown since (`mainSizer`) and holds
// a PR that would go over (`overBudget`). Pure but for the lookups passed in; unit tests: bundleGate.test.ts.

/** The check run that carries the record: ci.yml's job name. */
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

/**
 * The commit of main a build stands on, from `git cat-file commit HEAD`: a PR's CI checks out GitHub's merge of the PR
 * into main, whose first parent is main; any other commit is its own.
 */
function mainOf(commit, head) {
  const parents = [...commit.split('\n\n')[0].matchAll(/^parent ([0-9a-f]{40})$/gm)].map((m) => m[1])
  return parents.length > 1 ? parents[0] : head
}

/** The workflow command that records a build: GitHub keeps it as an annotation of the job's check run. */
const recordLine = (record) => `::notice title=${RECORD_TITLE}::${JSON.stringify(record)}`

const isSizes = (o) => Boolean(o) && typeof o === 'object' && Object.values(o).length > 0 && Object.values(o).every(Number.isFinite)

/** `{ main, sizes, ceilings }` (bytes) from a check run's annotations, or null when there is none or it can't be read. */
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
 * What main measures at a commit, as `async (sha) => sizes | null`. `commits`: main's, newest first. `builtOn(commit)`:
 * the record of CI's own run on that commit; `mergedAs(commit)`: the record of the PR it merged. Merges come faster than CI
 * runs on main, so a commit without a run of its own is the one before it plus what its PR added to the main it was built
 * on; a merge with no record either (a docs-only PR builds nothing) adds nothing. Null: no measured commit in `commits`.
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

/** `sizes` plus what changed between `from` and `to`. */
function plusGrowth(sizes, from, to) {
  const keys = new Set([...Object.keys(sizes), ...Object.keys(to)])
  return Object.fromEntries([...keys].map((k) => [k, (sizes[k] ?? 0) + (to[k] ?? 0) - (from[k] ?? 0)]))
}

/**
 * Bytes an estimate may be short by: gzip sizes don't add up exactly. Over the 286 merges of 23-29 Dec 2026 the total
 * CI measured afterwards was never more than 95 B over the estimate (#3023). Never more than either side added.
 */
const MARGIN = 100

/**
 * The budgets a PR would break on today's main, as `[{ key, size, ceiling, added, grown }]` (bytes). `pr`: its CI record;
 * `then` / `now`: main's `{ sizes, ceilings }` at the commit that CI built on and today. A budget the PR itself changed
 * counts as it sets it, any other as main has it now. A key the PR doesn't grow is never its fault, nor is one already
 * over on main that it grows by no more than MARGIN (other chunks' hashed names alone move a gzip size that much), or
 * nothing could merge until main is trimmed.
 */
function overBudget(pr, then, now) {
  const over = []
  for (const [key, measured] of Object.entries(pr.sizes)) {
    const added = measured - (then.sizes[key] ?? 0)
    const grown = (now.sizes[key] ?? 0) - (then.sizes[key] ?? 0)
    const ceiling = pr.ceilings[key] === then.ceilings[key] ? now.ceilings[key] : pr.ceilings[key]
    const size = measured + grown
    const blameless = now.sizes[key] > ceiling ? MARGIN : 0
    const margin = Math.max(0, Math.min(MARGIN, added, grown))
    if (added > blameless && size + margin > ceiling) over.push({ key, size, ceiling, added, grown })
  }
  return over
}

const kb = (bytes) => (bytes / 1024).toFixed(2)
const NAMES = { total: 'total JS', largest: 'the largest chunk', startup: 'startup JS', shared: 'shared JS' }

/** One `overBudget` entry in words. */
const overLine = ({ key, size, ceiling, added, grown }) =>
  `${NAMES[key] ?? `\`${key}\``}: about ${kb(size)} KB gz, budget ${kb(ceiling)} KB (this PR adds ${kb(added)} KB; \`main\` changed by ${kb(grown)} KB since this PR's CI run)`

module.exports = { RECORD_CHECK, MARGIN, ceilings, mainOf, recordLine, readRecord, mainSizer, overBudget, overLine }
