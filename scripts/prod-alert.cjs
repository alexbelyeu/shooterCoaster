// Alerting for the production suites (prod-smoke.yml, #352): one `agent:prod-broken` issue per suite, which is the
// state. Opened on green → red, closed on the next green run; while open, a red nightly edits its one
// "latest red run" comment there (#3171) and a red deploy check stays silent; CI's red-main issue is never touched.
// EXIT_CODE is the check step's: 0 green, 124 / 137 stopped by `timeout` at the cap, INCONCLUSIVE when production
// redeployed mid-run and no single build was tested (#822: neither opens nor closes the issue), anything else red.
// TESTED_SHA, when it is a commit SHA, is the commit the suite tested (the nightly's prod-ref, #1118); else the workflow's own
// commit (deployedRef.cjs prints `main` when it can't find the deployed commit, and that names no build).

const fs = require('node:fs')

const LABEL = 'agent:prod-broken'
const TIMED_OUT = [124, 137]
const INCONCLUSIVE = 3 // e2e/buildFingerprint.mjs INCONCLUSIVE_EXIT
const SUITES = {
  deploy: { title: 'Production deploy check failing', name: 'deploy health check', results: 'prod-check.json' },
  nightly: { title: 'Production nightly smoke failing', name: 'nightly full smoke', results: 'results.json', latestComment: true },
}

// ---------- pure rules (unit-tested in prod-alert.test.ts) ----------

const marker = (suite) => `<!-- prod-smoke:${suite} -->`
const latestMarker = (suite) => `<!-- prod-smoke:${suite}:latest -->`

function ownIssue(openIssues, suite) {
  return openIssues.find((i) => (i.body || '').includes(marker(suite)))
}

/**
 * `open` (green → red), `close` (red → green), `update` (still red, on a suite with a `latestComment`), or `none`: a
 * deploy check still red stays quiet, and an inconclusive run (`red` null: it tested no single build) says nothing either way.
 */
function decide(red, issue, suite) {
  if (red === null) return 'none'
  if (red && issue) return SUITES[suite].latestComment ? 'update' : 'none'
  if (red) return 'open'
  return issue ? 'close' : 'none'
}

/**
 * From prod-check.json (`{ checks, running }`) or the smoke's results.json (an array). A check failed on a run that
 * production redeployed under (`inconclusive`, #822) counts only with `{ inconclusive: true }`.
 */
function failedChecks(results, { inconclusive = false } = {}) {
  const checks = Array.isArray(results) ? results : results?.checks ?? []
  return checks.filter((c) => !c.ok && !!c.inconclusive === inconclusive).map((c) => ({ id: c.id, problems: c.problems ?? [] }))
}

const checkList = (failed) => failed
  .map((c) => `- **${c.id}**: ${c.problems.slice(0, 3).join('; ') || 'failed'}${c.problems.length > 3 ? ` (+${c.problems.length - 3} more)` : ''}`)
  .join('\n')

function whatHappened({ exitCode, capMinutes, results }) {
  if (exitCode === INCONCLUSIVE) {
    return `Inconclusive, not red: production redeployed mid-run, so no single build was tested. The next nightly tests the new build. Failed across the two builds:\n${checkList(failedChecks(results, { inconclusive: true }))}`
  }
  const failed = failedChecks(results)
  const list = checkList(failed)
  const running = !Array.isArray(results) && results?.running ? ` while running **${results.running}**` : ''
  if (TIMED_OUT.includes(exitCode)) {
    if (!results) return `Timed out after ${capMinutes} min before the suite reported any result.`
    return failed.length
      ? `Timed out after ${capMinutes} min${running}. Failed before that:\n${list}`
      : `Timed out after ${capMinutes} min${running}, no check failed.`
  }
  if (failed.length) return `${failed.length === 1 ? 'Check' : 'Checks'} failed:\n${list}`
  return `Exited with code ${exitCode} before any check failed${running} (a crash, not a failed check: see the run log).`
}

function issueBody({ suite, exitCode, capMinutes, results, runUrl, sha, event }) {
  return [
    `The production ${SUITES[suite].name} went red (${event}, \`${sha.slice(0, 7)}\`).`,
    '',
    whatHappened({ exitCode, capMinutes, results }),
    '',
    `Run: ${runUrl} (artifacts: screenshots + \`${SUITES[suite].results}\`).`,
    '',
    `${SUITES[suite].latestComment ? 'Further red runs update one comment below' : 'Further red runs stay quiet'}; this issue closes itself on the next green ${SUITES[suite].name}.`,
    marker(suite),
  ].join('\n')
}

/** The one comment a still-red suite keeps up to date: the newest red run only. */
function latestComment({ suite, exitCode, capMinutes, results, runUrl, sha, event }) {
  return [
    `**Latest red run** of the ${SUITES[suite].name} (${event}, \`${sha.slice(0, 7)}\`): ${runUrl}`,
    '',
    whatHappened({ exitCode, capMinutes, results }),
    '',
    'Each red run edits this comment.',
    latestMarker(suite),
  ].join('\n')
}

const closeComment = ({ suite, runUrl, sha }) =>
  `The production ${SUITES[suite].name} is green again at \`${sha.slice(0, 7)}\`: ${runUrl}. Closing.`

// ---------- GitHub side ----------

function readResults(dir, suite) {
  try {
    return JSON.parse(fs.readFileSync(`${dir}/${SUITES[suite].results}`, 'utf8'))
  } catch {
    return null
  }
}

function testedSha(env, context) {
  return /^[0-9a-f]{7,40}$/i.test(env.TESTED_SHA || '') ? env.TESTED_SHA : context.sha
}

/** Edits the workflow's own latest-run comment, or posts it: an agent's comment that quotes the marker is left alone. */
async function putLatestComment(github, repo, issue_number, suite, body) {
  const comments = await github.paginate(github.rest.issues.listComments, { ...repo, issue_number, per_page: 100 })
  const own = comments.find((c) => c.user?.login === 'github-actions[bot]' && (c.body || '').includes(latestMarker(suite)))
  if (own) await github.rest.issues.updateComment({ ...repo, comment_id: own.id, body })
  else await github.rest.issues.createComment({ ...repo, issue_number, body })
}

/** Called from actions/github-script. */
module.exports = async function run({ github, context, core, env = process.env }) {
  const suite = env.SUITE
  if (!SUITES[suite]) throw new Error(`unknown suite "${suite}"`)
  const exitCode = Number(env.EXIT_CODE)
  const red = exitCode === INCONCLUSIVE ? null : exitCode !== 0
  const runUrl = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`
  const open = await github.paginate(github.rest.issues.listForRepo, { ...context.repo, state: 'open', labels: LABEL, per_page: 100 })
  const issue = ownIssue(open, suite)
  const action = decide(red, issue, suite)
  const facts = { suite, exitCode, capMinutes: Number(env.CAP_MINUTES), results: readResults(env.RESULTS_DIR || 'e2e-results', suite), runUrl, sha: testedSha(env, context), event: context.eventName }
  if (action === 'open') {
    const created = await github.rest.issues.create({
      ...context.repo, title: SUITES[suite].title, body: issueBody(facts), labels: [LABEL, 'P1', 'type:bug'],
    })
    core.info(`opened #${created.data.number}`)
  } else if (action === 'close') {
    await github.rest.issues.createComment({ ...context.repo, issue_number: issue.number, body: closeComment(facts) })
    await github.rest.issues.update({ ...context.repo, issue_number: issue.number, state: 'closed', state_reason: 'completed' })
    core.info(`closed #${issue.number}`)
  } else if (action === 'update') {
    await putLatestComment(github, context.repo, issue.number, suite, latestComment(facts))
    core.info(`still red: brought #${issue.number}'s latest-run comment up to date`)
  } else {
    core.info(red === null ? 'inconclusive (production redeployed mid-run): no alert' : red ? `still red, #${issue.number} already open: no alert` : 'green, nothing open')
  }
  if (red === null) core.warning(whatHappened(facts).split('\n')[0])
  await core.summary
    .addHeading(`Production ${SUITES[suite].name}: ${red === null ? 'inconclusive' : red ? 'red' : 'green'}`, 3)
    .addRaw(red === false ? 'Every check passed.' : whatHappened(facts), true)
    .write()
}

module.exports.INCONCLUSIVE = INCONCLUSIVE
module.exports.decide = decide
module.exports.ownIssue = ownIssue
module.exports.failedChecks = failedChecks
module.exports.whatHappened = whatHappened
module.exports.issueBody = issueBody
module.exports.latestComment = latestComment
module.exports.closeComment = closeComment
module.exports.marker = marker
module.exports.testedSha = testedSha
