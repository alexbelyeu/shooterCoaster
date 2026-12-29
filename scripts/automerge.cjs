// The merge gate for the autonomous studio: squash-merges PRs labelled
// `agent:qa-approved` once the `verify` check is green on their head commit.
//
// Run by .github/workflows/automerge.yml (actions/github-script) on PR events, after
// every CI run whatever its conclusion, and as a best-effort scheduled sweep (GitHub
// runs it every few hours, not every 10 minutes), so a missed or stale event can't
// strand an approved PR for good. Runs may overlap (no concurrency group, #1568), so
// every write is safe to repeat: a merge pins the head SHA, labels are idempotent,
// comments are deduped, and a failed merge re-reads the PR before acting on it. Each run picks its candidate PRs, puts every one through the
// same checks, merges what passes and says why it skipped the rest: a PR comment
// (once per reason and head) for approved PRs, and one line per PR in the job summary.
// An approved PR whose `verify` was cancelled gets its CI run re-run (twice at most, `MAX_RERUN_ATTEMPT`), unless
// a step in that run failed: then the comment names the step and nothing is re-run (#1849).
// An approved PR that conflicts with main goes back to Fix instead of sitting approved,
// and an API error on one PR never stops the run (or the CI dispatch after its merges).
// Its `revoke-on-push` job (`revoke`) sends an approved PR back to QA on a push of a head
// QA hasn't approved.
// Two PRs that each fit the bundle budget can go over it together (#3023): before a merge the gate adds what main has
// grown since the PR's CI run to what that run measured (bundleGate.cjs) and hands back a PR that would go over, at most
// `MAX_BUDGET_HANDBACKS` times. With no figures to add up it merges.
//
// Local dry run of the sweep through the `gh` CLI (prints what it would do, writes nothing):
//   node scripts/automerge.cjs --dry-run

const { RECORD_CHECK, ceilings, readRecord, mainSizer, overBudget, overLine } = require('./bundleGate.cjs')

const APPROVED = 'agent:qa-approved'
const CHANGES_REQUESTED = 'agent:changes-requested'
/** Marks a conflict-only hand-back while Fix has it (with CHANGES_REQUESTED); cleared when the PR is approved again. */
const CONFLICT = 'agent:conflict'
/**
 * An approved PR held back while it conflicts: the hand-back slots are full, an older one waits first, or its branch
 * isn't one Fix takes. The studio-health watchdog leaves it alone for 12 h (studioHealthRules.cjs rule 5); cleared
 * when it's handed back, stops conflicting or merges.
 */
const WAITING = 'agent:merge-waiting'
/**
 * At most this many approved PRs are handed back for a conflict at once; the rest wait approved (WAITING), and any run
 * that finds a free slot hands back the oldest waiting one first. Waiting PRs are picked up by the next run: after any
 * CI run, or the sweep the control center starts every 12 minutes while an approved PR waits. Merge jobs run side by
 * side (no concurrency group, #1568), so two at once can briefly go one over.
 * On 4 Dec every conflicting PR was handed back together: 45 branches re-merged main at once, each merge broke
 * the others, and the bot bounced PRs 94 times in a day (a Fix and a QA session each).
 */
const HANDBACK_SLOTS = 2
/**
 * Highest attempt of a CI run the gate re-runs after it was cancelled: two re-runs, then it says so and waits. A
 * cancelled run (the control center's queue janitor, or a run superseded under the same head) left an approved PR's
 * `verify` cancelled for good: nothing pushes to the head, so CI never ran again (#1519, #1488 sat 69 h, #1771).
 */
const MAX_RERUN_ATTEMPT = 2
/**
 * Times one PR is handed back because it would go over the bundle budget on today's main (#3023); after that it merges on
 * its own green `verify`, so an estimate that is wrong, or a main that keeps moving, can't hold it for good.
 */
const MAX_BUDGET_HANDBACKS = 2

// ---------- pure rules (unit-tested in automerge.test.ts) ----------

const hasLabel = (pr, name) => (pr.labels || []).some((l) => l.name === name)

/** Fix (on label) takes only `agent/*` branches (fix-on-label.md step 1). */
const fixTakes = (pr) => String(pr.head?.ref || '').startsWith('agent/')

/** Open PRs Fix is resolving a conflict on: an `agent/*` branch labelled both changes-requested and conflict. */
function conflictFixes(openPrs) {
  return openPrs.filter((p) => p.state === 'open' && fixTakes(p) && hasLabel(p, CHANGES_REQUESTED) && hasLabel(p, CONFLICT)).map((p) => p.number)
}

/** Approved PRs older than `number` held back with WAITING: they get a freed slot first. */
function olderWaiting(openPrs, number) {
  return openPrs.filter((p) => p.state === 'open' && p.number < number && fixTakes(p) && hasLabel(p, APPROVED) && hasLabel(p, WAITING)).map((p) => p.number)
}

/** Unique PR numbers, ascending, from any number of lists of `{ number }`. */
function unionNumbers(...lists) {
  return [...new Set(lists.flat().map((p) => p.number))].sort((a, b) => a - b)
}

/** The sweep: every open PR labelled approved. */
function sweepNumbers(openPrs) {
  return openPrs.filter((p) => p.state === 'open' && hasLabel(p, APPROVED)).map((p) => p.number).sort((a, b) => a - b)
}

/** CI jobs that `verify` waits on (ci.yml `verify.needs`, held to it by automerge.test.ts): GitHub creates the `verify` check only once they end. */
const isVerifyNeed = (name) =>
  name === 'changes' || name === 'unit + build' || name === 'lighthouse' || name.startsWith('smoke (') || name.startsWith('pacing (') || name === 'offline (service worker)'

/**
 * The newest `verify` check run of a commit, or a `waiting` stand-in (with the commit's `head_sha`) while a job it
 * needs is unfinished or started after it (a "Re-run failed jobs" keeps the first attempt's red `verify` until the
 * re-run ends, #369), or undefined when CI hasn't started.
 */
function latestVerify(checkRuns) {
  const verify = checkRuns.filter((r) => r.name === 'verify').sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0]
  const pending = checkRuns.find((r) => isVerifyNeed(r.name) &&
    (r.status !== 'completed' || (verify && Date.parse(r.started_at) > Date.parse(verify.started_at))))
  if (pending) return { name: 'verify', status: 'waiting', head_sha: pending.head_sha }
  return verify
}

/**
 * Branches auto-merge takes once QA approves: the studio's agents' (`agent/*`) and Alex's own Claude sessions'
 * (`claude/*`, which the Claude app names them). Since 2 Dec Alex merges nothing by hand: three approved `claude/*` PRs
 * sat a day and a half waiting for him (#1246, #1307, #1308). Any other branch is a person's and waits for them.
 */
function mergeableBranch(ref) {
  return typeof ref === 'string' && (ref.startsWith('agent/') || ref.startsWith('claude/'))
}

/**
 * What to do with one PR: `merge`, `wait` (verify still running), `rerun` (verify was cancelled: run CI again),
 * `skip` (approved but blocked: worth telling the PR), `handback` (it conflicts with main: back to Fix) or
 * `ignore` (not approved or not open: nothing to say).
 * `verify` is the newest `verify` check run on the head commit (undefined when there is none).
 * The conflict check comes before verify's: CI doesn't run on a conflicting PR.
 */
function decide(pr, verify, repoFullName) {
  if (pr.state !== 'open') return { action: 'ignore', reason: 'not open' }
  if (!hasLabel(pr, APPROVED)) return { action: 'ignore', reason: 'not approved' }
  if (pr.draft) return { action: 'skip', reason: 'the PR is a draft' }
  if (pr.base.ref !== 'main') return { action: 'skip', reason: `its base is \`${pr.base.ref}\`, not \`main\`` }
  if (pr.head.repo?.full_name?.toLowerCase() !== repoFullName.toLowerCase()) return { action: 'skip', reason: 'its head branch is on a fork' }
  if (!mergeableBranch(pr.head.ref)) return { action: 'skip', reason: `\`${pr.head.ref}\` is not an \`agent/*\` or \`claude/*\` branch` }
  if (pr.mergeable === false) return { action: 'handback', reason: 'it conflicts with `main`' }
  if (!verify) return { action: 'skip', reason: 'there is no `verify` check on the head commit' }
  if (verify.status !== 'completed') return { action: 'wait', reason: `\`verify\` is ${verify.status.replace('_', ' ')}` }
  if (verify.conclusion === 'cancelled') return { action: 'rerun', reason: '`verify` was cancelled on the head commit' }
  if (verify.conclusion !== 'success') return { action: 'skip', reason: `\`verify\` is ${verify.conclusion} on the head commit` }
  return { action: 'merge', reason: 'approved and verify is green' }
}

/**
 * The first failed step of a CI run's jobs (`GET …/actions/runs/{id}/jobs`, its latest attempt), as
 * `{ job, step }`, or null when nothing failed. A `verify` that ends cancelled can hide a red step: once a job
 * fails, the rest of the run is cancelled (the failing job itself sometimes reads `cancelled`), and re-running it
 * fails the same way. #1841 sat approved 8 h on two re-runs of a bundle budget failure reported as "cancelled" (#1849).
 */
function failedStep(jobs) {
  for (const job of jobs || []) {
    const step = (job.steps || []).find((s) => s.conclusion === 'failure')
    if (step) return { job: job.name, step: step.name }
    if (job.conclusion === 'failure') return { job: job.name, step: null }
  }
  return null
}

/** The Actions run id of a check run, from its `details_url` (`…/actions/runs/<id>/job/<job>`). */
function runIdOf(checkRun) {
  const m = /\/actions\/runs\/(\d+)/.exec(checkRun?.details_url || '')
  return m ? Number(m[1]) : null
}

const skipComment = (reason, sha) =>
  `Auto-merge skipped: ${reason}.\nHead: \`${sha}\`. Retried after every CI run and on the scheduled sweep.`

const failComment = (message, sha) =>
  `Auto-merge failed: ${message}\nHead: \`${sha}\`. Retried after every CI run and on the scheduled sweep.`

/**
 * GitHub's merge API answers a conflict with "Pull Request is not mergeable" or, when the
 * PR's `mergeable` was still being computed, "Pull Request has merge conflicts" (#296 sat
 * approved and conflicting for a day on that wording).
 */
const isConflictError = (message) => /not mergeable|merge conflicts?/i.test(message)

// builder.md step 1 and qa.md "Light re-review" key their light path on this wording.
const handbackComment = (sha) =>
  [
    'Auto-merge failed: this branch conflicts with `main`.',
    `Head: \`${sha}\`. Merge conflict only; full review passed: QA's approval of this head stands, and this is not a QA send-back (it doesn't count towards the 3).`,
    '',
    `Changes requested (\`${APPROVED}\` → \`${CHANGES_REQUESTED}\`):`,
    '1. `bash scripts/merge-main.sh` (merges `origin/main`; doc files keep both sides): no rebase, no force-push.',
    "2. Resolve each conflict keeping both sides' behaviour. Change nothing else.",
    '3. Run `bash scripts/ship-check.sh`, push, and swap the label to `agent:needs-qa` for a light re-review.',
  ].join('\n')

const BUDGET_FAILED = "Auto-merge failed: over the bundle budget on today's `main`."

// fix-on-label.md step 2, builder.md step 1 and qa.md "Light re-review" key on BUDGET_FAILED's wording.
const budgetComment = (over, sha, fixIt) =>
  [
    BUDGET_FAILED,
    `Head: \`${sha}\`. Its own CI run fits, but with what has merged since it would turn \`main\` red:`,
    ...over.map((o) => `- ${overLine(o)}`),
    '',
    "It needs `main` merged in, not a CI re-run: GitHub re-runs a job on the same merge commit, so it would measure the old `main` again.",
    ...(fixIt
      ? [
          `This is not a QA send-back (it doesn't count towards the 3). Changes requested (\`${APPROVED}\` → \`${CHANGES_REQUESTED}\`):`,
          '1. `bash scripts/merge-main.sh`: no rebase, no force-push.',
          "2. `bash scripts/ship-check.sh`. If the bundle is over, trim this PR's own bytes until it fits; never raise the budget. If it fits, change nothing else.",
          '3. Push, and swap the label to `agent:needs-qa`: a light re-review if only `main` was merged in.',
        ]
      : ["Fix doesn't take this branch: its owner merges `main` and trims it if it is still over. Checked again on every sweep until then."]),
  ].join('\n')

/** The gate's budget hand-backs on a PR, as `{ here, earlier }`: whether this head has one, and how many other heads did. */
function budgetHandbacks(comments, sha) {
  const heads = new Set(comments
    .filter((c) => c.user?.type === 'Bot' && c.body?.startsWith(BUDGET_FAILED))
    .map((c) => /Head: `(\w+)`/.exec(c.body)?.[1]))
  const here = heads.delete(sha)
  return { here, earlier: heads.size }
}

/** False when the newest auto-merge comment on the PR already says exactly this. */
function shouldComment(body, comments) {
  const ours = comments.filter((c) => c.user?.type === 'Bot' && /^Auto-merge (skipped|failed):/.test(c.body || ''))
  const latest = ours.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).at(-1)
  return !latest || latest.body !== body
}

/**
 * The head the newest QA decision approved: the `Reviewed head \`<sha>\`` of the latest
 * `QA: …` comment by a repo member when it is a `QA: approved` one (review-one-pr.md),
 * else null (no decision yet, or the latest is a change request).
 */
function approvedHead(comments) {
  const decisions = comments.filter(
    (c) => ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(c.author_association) && /^QA: /.test(c.body || ''),
  )
  const latest = decisions.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).at(-1)
  if (!latest || !/^QA: approved/.test(latest.body)) return null
  return latest.body.match(/Reviewed head `([0-9a-f]{7,40})`/i)?.[1].toLowerCase() ?? null
}

/** True when QA's approval of `reviewed` (a full or abbreviated SHA) covers head `sha`. */
const approvalCovers = (reviewed, sha) => Boolean(reviewed && sha && sha.toLowerCase().startsWith(reviewed))

// ---------- the run ----------

/** Every page of a GET list endpoint (at most `maxPages` of 100). Shared with studio-health.cjs. */
async function getAll(api, route, params, maxPages = Infinity) {
  const out = []
  for (let page = 1; page <= maxPages; page++) {
    const batch = await api(`GET ${route}`, { ...params, per_page: 100, page })
    out.push(...batch)
    if (batch.length < 100) break
  }
  return out
}

async function candidates(api, event, payload, owner, log) {
  if (event === 'pull_request') return [payload.pull_request.number]
  if (event !== 'workflow_run') return sweepNumbers(await getAll(api, '/repos/{owner}/{repo}/pulls', { state: 'open' }))

  // After CI: any one of these lookups can come back empty or stale, so take the union.
  const run = payload.workflow_run
  const [byBranch, byCommit] = await Promise.all([
    getAll(api, '/repos/{owner}/{repo}/pulls', { state: 'open', head: `${owner}:${run.head_branch}` }),
    api('GET /repos/{owner}/{repo}/commits/{commit_sha}/pulls', { commit_sha: run.head_sha }),
  ])
  const numbers = unionNumbers(run.pull_requests || [], byBranch, byCommit.filter((p) => p.state === 'open'))
  if (!numbers.length && mergeableBranch(run.head_branch)) {
    log.warning(`CI run ${run.id} on ${run.head_branch} (${run.head_sha.slice(0, 7)}): no open PR found; the scheduled sweep will pick it up if it is approved`)
  }
  return numbers
}

/**
 * Reads the bundle figures of one gate run: `check(pr, checkRuns)` gives the budgets `pr` would break on today's main
 * (`over`) and a few words for the log. A figure that is missing or can't be read is never a reason to hold a PR.
 */
function bundleChecker(api, log) {
  const recordIn = async (checkRuns) => {
    const runs = checkRuns.filter((r) => r.name === RECORD_CHECK && r.status === 'completed')
      .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))
    for (const run of runs) {
      const record = readRecord(await getAll(api, '/repos/{owner}/{repo}/check-runs/{check_run_id}/annotations', { check_run_id: run.id }))
      if (record) return record
    }
    return null
  }
  /** `read` once per commit: the PRs of one sweep share main's history. */
  const once = (read) => {
    const seen = new Map()
    return (commit) => {
      if (!seen.has(commit.sha)) seen.set(commit.sha, read(commit))
      return seen.get(commit.sha)
    }
  }
  const recordAt = async (ref) =>
    recordIn((await api('GET /repos/{owner}/{repo}/commits/{ref}/check-runs', { ref, check_name: RECORD_CHECK, per_page: 100 })).check_runs)
  const builtOn = once((commit) => recordAt(commit.sha))
  const mergedAs = once(async (commit) => {
    const number = /\(#(\d+)\)$/.exec(commit.commit.message.split('\n')[0])?.[1]
    if (!number) return null
    return recordAt((await api('GET /repos/{owner}/{repo}/pulls/{pull_number}', { pull_number: Number(number) })).head.sha)
  })
  const ceilingsAt = async (ref) => {
    const file = await api('GET /repos/{owner}/{repo}/contents/{path}', { path: 'budgets.json', ref })
    return ceilings(JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')))
  }

  return async (pr, checkRuns) => {
    try {
      const record = await recordIn(checkRuns)
      if (!record) return { over: [], text: 'no bundle record' }
      const commits = await api('GET /repos/{owner}/{repo}/commits', { sha: 'main', per_page: 100 })
      const today = commits[0].sha
      if (record.main === today) return { over: [], text: "bundle measured on today's main" }
      const sizesAt = mainSizer(commits, { builtOn, mergedAs })
      const [then, now] = [await sizesAt(record.main), await sizesAt(today)]
      if (!then || !now) return { over: [], text: 'no bundle figures for main' }
      const over = overBudget(record, { sizes: then, ceilings: await ceilingsAt(record.main) }, { sizes: now, ceilings: await ceilingsAt(today) })
      return { over, text: over.length ? over.map(overLine).join('; ') : "bundle fits today's main" }
    } catch (e) {
      log.warning(`#${pr.number}: bundle figures unreadable, not checked: ${e.message}`)
      return { over: [], text: 'bundle figures unreadable' }
    }
  }
}

async function runGate({ api, event, payload, owner, repo, dryRun, log }) {
  const numbers = await candidates(api, event, payload, owner, log)
  const lines = []
  const note = (number, text) => {
    lines.push(`#${number}: ${text}`)
    log.info(`#${number}: ${text}`)
  }
  const comment = async (number, body) => {
    const comments = await getAll(api, '/repos/{owner}/{repo}/issues/{issue_number}/comments', { issue_number: number })
    if (!shouldComment(body, comments)) return
    if (dryRun) log.info(`#${number}: [dry run] would comment: ${body.split('\n')[0]}`)
    else await api('POST /repos/{owner}/{repo}/issues/{issue_number}/comments', { issue_number: number, body })
  }

  // Open PRs, read once per run; hand-backs and holds made in this run are tracked on top.
  let open = null
  const openPrs = async () => (open ??= await getAll(api, '/repos/{owner}/{repo}/pulls', { state: 'open' }))
  let inFix = null
  const handedBack = new Set()
  const heldNow = new Set()

  const removeLabel = async (pr, name) => {
    if (!hasLabel(pr, name) || dryRun) return
    try { await api('DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}', { issue_number: pr.number, name }) } catch { /* gone */ }
  }
  // A dry run counts its would-be hand-backs too, so it reports what a real run would do.
  const hold = async (pr, why) => {
    if (fixTakes(pr)) heldNow.add(pr.number)
    if (!hasLabel(pr, WAITING) && !dryRun) await api('POST /repos/{owner}/{repo}/issues/{issue_number}/labels', { issue_number: pr.number, labels: [WAITING] })
    note(pr.number, `waiting: it conflicts with main, ${why} (${pr.head.sha.slice(0, 7)})`)
  }

  // Add before remove: if a label call fails the PR stays approved, so the next sweep retries.
  const handBack = async (pr) => {
    const { number } = pr
    const sha = pr.head.sha
    if (!fixTakes(pr)) return hold(pr, `and its branch \`${pr.head.ref}\` isn't one Fix takes: its owner merges main`)
    if (inFix === null) inFix = conflictFixes(await openPrs()).length
    if (inFix >= HANDBACK_SLOTS) return hold(pr, `and ${inFix} conflict fixes are in progress (at most ${HANDBACK_SLOTS})`)
    const older = [...new Set([...olderWaiting(await openPrs(), number), ...[...heldNow].filter((n) => n < number)])].filter((n) => !handedBack.has(n))
    if (older.length) return hold(pr, `and older ones wait first (#${older.join(', #')})`)
    inFix++
    handedBack.add(number)
    if (dryRun) {
      note(number, `[dry run] would hand back to Fix: it conflicts with main (${sha.slice(0, 7)})`)
      return
    }
    await comment(number, handbackComment(sha))
    await api('POST /repos/{owner}/{repo}/issues/{issue_number}/labels', { issue_number: number, labels: [CHANGES_REQUESTED, CONFLICT] })
    await api('DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}', { issue_number: number, name: APPROVED })
    await removeLabel(pr, WAITING)
    note(number, `handed back to Fix: it conflicts with main (${sha.slice(0, 7)})`)
  }

  // Labels as in handBack: add before remove. No conflict slot: a budget fix doesn't make other branches re-merge main.
  const handBackOverBudget = async (pr, bundle, saidHere) => {
    const { number } = pr
    const sha = pr.head.sha
    const why = `over the bundle budget on today's main: ${bundle.text} (${sha.slice(0, 7)})`
    const fixIt = fixTakes(pr)
    if (dryRun) {
      note(number, `[dry run] would ${fixIt ? 'hand back to Fix' : 'hold for its owner'}: ${why}`)
      return
    }
    if (!saidHere) await api('POST /repos/{owner}/{repo}/issues/{issue_number}/comments', { issue_number: number, body: budgetComment(bundle.over, sha, fixIt) })
    if (fixIt) {
      await api('POST /repos/{owner}/{repo}/issues/{issue_number}/labels', { issue_number: number, labels: [CHANGES_REQUESTED] })
      await api('DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}', { issue_number: number, name: APPROVED })
    }
    note(number, `${fixIt ? 'handed back to Fix' : 'held for its owner'}: ${why}`)
  }

  // "Re-run failed jobs" re-runs the cancelled ones too and keeps the green ones; latestVerify waits for it (#369).
  const rerun = async (pr, verify) => {
    const { number } = pr
    const sha = pr.head.sha.slice(0, 7)
    const runId = runIdOf(verify)
    const ci = runId && await api('GET /repos/{owner}/{repo}/actions/runs/{run_id}', { run_id: runId })
    const failed = ci && failedStep((await api('GET /repos/{owner}/{repo}/actions/runs/{run_id}/jobs', { run_id: runId, per_page: 100 })).jobs)
    if (failed) {
      const where = failed.step ? `\`${failed.job}\` failed at \`${failed.step}\`` : `\`${failed.job}\` failed`
      const reason = `\`verify\` was cancelled after ${where} on the head commit; a re-run fails the same way, so fix that first`
      note(number, `skipped: ${reason} (${sha})`)
      await comment(number, skipComment(reason, pr.head.sha))
      return
    }
    if (!ci || ci.run_attempt > MAX_RERUN_ATTEMPT) {
      const reason = ci ? `\`verify\` was cancelled on the head commit, and CI has already been re-run ${ci.run_attempt - 1} times` : '`verify` was cancelled on the head commit'
      note(number, `skipped: ${reason} (${sha})`)
      await comment(number, skipComment(reason, pr.head.sha))
      return
    }
    if (dryRun) {
      note(number, `[dry run] would re-run CI run ${runId}: \`verify\` was cancelled (${sha})`)
      return
    }
    await api('POST /repos/{owner}/{repo}/actions/runs/{run_id}/rerun-failed-jobs', { run_id: runId })
    note(number, `re-ran CI run ${runId} (attempt ${ci.run_attempt + 1}): \`verify\` was cancelled (${sha})`)
  }

  const checkBundle = bundleChecker(api, log)
  const merged = []
  const gatePr = async (number) => {
    const pr = await api('GET /repos/{owner}/{repo}/pulls/{pull_number}', { pull_number: number })
    let verify
    let checkRuns = []
    if (pr.state === 'open' && hasLabel(pr, APPROVED)) {
      const { check_runs } = await api('GET /repos/{owner}/{repo}/commits/{ref}/check-runs', { ref: pr.head.sha, per_page: 100 })
      checkRuns = check_runs
      verify = latestVerify(check_runs)
    }
    const verdict = decide(pr, verify, `${owner}/${repo}`)
    const sha = pr.head.sha.slice(0, 7)
    if (pr.state === 'open' && hasLabel(pr, APPROVED)) {
      // Approved again: any conflict fix is over. Not conflicting any more: it isn't held.
      await removeLabel(pr, CONFLICT)
      if (verdict.action !== 'handback') await removeLabel(pr, WAITING)
    }
    if (verdict.action === 'ignore' || verdict.action === 'wait') {
      note(number, `${verdict.action === 'wait' ? 'waiting' : 'not a candidate'}: ${verdict.reason} (${sha})`)
      return
    }
    if (verdict.action === 'skip') {
      note(number, `skipped: ${verdict.reason} (${sha})`)
      await comment(number, skipComment(verdict.reason, pr.head.sha))
      return
    }
    if (verdict.action === 'handback') return handBack(pr)
    if (verdict.action === 'rerun') return rerun(pr, verify)
    const bundle = await checkBundle(pr, checkRuns)
    if (bundle.over.length) {
      const comments = await getAll(api, '/repos/{owner}/{repo}/issues/{issue_number}/comments', { issue_number: number })
      const { here, earlier } = budgetHandbacks(comments, pr.head.sha)
      if (earlier < MAX_BUDGET_HANDBACKS) return handBackOverBudget(pr, bundle, here)
      bundle.text = `handed back ${earlier} times over the bundle budget already, so not again: ${bundle.text}`
    }
    if (dryRun) {
      note(number, `[dry run] would merge (${sha}): ${bundle.text}`)
      return
    }
    try {
      await api('PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge', {
        pull_number: number, sha: pr.head.sha, merge_method: 'squash', commit_title: `${pr.title} (#${number})`,
      })
    } catch (e) {
      log.warning(`#${number}: merge failed — ${e.message}`)
      // Merge jobs run side by side (automerge.yml has no concurrency group, #1568): another run may have just
      // merged this PR, or it changed under us, and GitHub answers that too with "not mergeable".
      const now = await api('GET /repos/{owner}/{repo}/pulls/{pull_number}', { pull_number: number })
      if (now.merged || now.state !== 'open' || now.head.sha !== pr.head.sha || !hasLabel(now, APPROVED)) {
        note(number, `not merged here: ${now.merged ? 'already merged' : 'it changed'} since this run read it (${sha})`)
        return
      }
      if (isConflictError(e.message)) return handBack(pr)
      lines.push(`#${number}: merge failed: ${e.message} (${sha})`)
      await comment(number, failComment(e.message, pr.head.sha))
      return
    }
    merged.push(number)
    note(number, `merged (${sha}): ${bundle.text}`)
  }

  for (const number of numbers) {
    try {
      await gatePr(number)
    } catch (e) {
      log.warning(`#${number}: error — ${e.message}`)
      lines.push(`#${number}: error: ${e.message}`)
    }
  }

  // Pushes made with GITHUB_TOKEN don't trigger ci.yml's `push: main`, so start
  // verify on main explicitly (workflow_dispatch is exempt from that rule). One
  // run covers every merge in this batch: it tests main's head.
  if (merged.length) {
    const list = merged.map((n) => `#${n}`).join(', ')
    try {
      const head = await api('GET /repos/{owner}/{repo}/branches/{branch}', { branch: 'main' })
      const label = `${list} (${head.commit.sha.slice(0, 7)})`
      await api('POST /repos/{owner}/{repo}/actions/workflows/{workflow_id}/dispatches', {
        workflow_id: 'ci.yml', ref: 'main', inputs: { merged: label },
      })
      log.info(`dispatched CI on main after ${label}`)
    } catch (e) {
      log.warning(`could not dispatch CI on main after ${list}: ${e.message}`)
      lines.push(`could not dispatch CI on main after ${list}: ${e.message}`)
    }
  }
  return { numbers, merged, lines }
}

const REVOKE_COMMENT = 'New commits after QA approval — approval removed, back to `agent:needs-qa`.'

/**
 * A push to an approved PR (`pull_request: synchronize`) sends it back to QA, unless QA
 * already approved the head it now has: when the Actions queue is slow, an approval of
 * the pushed head can land before this job runs (#1298, #1329). Reads the PR fresh, not
 * the event's copy, so a late job sees the labels and head as they are now.
 */
async function revokeOnPush({ api, payload, log }) {
  const number = payload.pull_request.number
  const pr = await api('GET /repos/{owner}/{repo}/pulls/{pull_number}', { pull_number: number })
  if (!hasLabel(pr, APPROVED)) return `#${number}: not approved, nothing to revoke`
  const comments = await getAll(api, '/repos/{owner}/{repo}/issues/{issue_number}/comments', { issue_number: number })
  const reviewed = approvedHead(comments)
  if (approvalCovers(reviewed, pr.head.sha)) return `#${number}: QA approved this head (${reviewed.slice(0, 7)}), approval kept`
  await api('DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}', { issue_number: number, name: APPROVED })
  await api('POST /repos/{owner}/{repo}/issues/{issue_number}/labels', { issue_number: number, labels: ['agent:needs-qa'] })
  await api('POST /repos/{owner}/{repo}/issues/{issue_number}/comments', { issue_number: number, body: REVOKE_COMMENT })
  log.info(`#${number}: approval revoked (reviewed ${reviewed ?? 'none'}, head ${pr.head.sha})`)
  return `#${number}: approval revoked: head ${pr.head.sha.slice(0, 7)} is not the reviewed head (${reviewed?.slice(0, 7) ?? 'none found'})`
}

/** actions/github-script's client as `api(route, params)`, scoped to this repo. */
const restApi = (github, { owner, repo }) => async (route, params = {}) =>
  (await github.request(route, { owner, repo, ...params })).data

/** Called from actions/github-script. */
module.exports = async function run({ github, context, core }) {
  const { owner, repo } = context.repo
  const api = restApi(github, context.repo)
  const dryRun = String(context.payload.inputs?.dry_run) === 'true'
  const { lines } = await runGate({ api, event: context.eventName, payload: context.payload, owner, repo, dryRun, log: core })
  await core.summary
    .addHeading(`Auto-merge (${context.eventName}${dryRun ? ', dry run' : ''})`, 3)
    .addRaw(lines.length ? lines.map((l) => `- ${l}`).join('\n') : '_No candidate PRs._', true)
    .write()
}

/** The `revoke-on-push` job, from actions/github-script. */
module.exports.revoke = async function revoke({ github, context, core }) {
  const line = await revokeOnPush({ api: restApi(github, context.repo), payload: context.payload, log: core })
  await core.summary.addHeading('Revoke on push', 3).addRaw(line, true).write()
}

module.exports.decide = decide
module.exports.approvedHead = approvedHead
module.exports.approvalCovers = approvalCovers
module.exports.revokeOnPush = revokeOnPush
module.exports.unionNumbers = unionNumbers
module.exports.sweepNumbers = sweepNumbers
module.exports.latestVerify = latestVerify
module.exports.isVerifyNeed = isVerifyNeed
module.exports.shouldComment = shouldComment
module.exports.isConflictError = isConflictError
module.exports.skipComment = skipComment
module.exports.failComment = failComment
module.exports.handbackComment = handbackComment
module.exports.budgetComment = budgetComment
module.exports.runGate = runGate
module.exports.mergeableBranch = mergeableBranch
module.exports.getAll = getAll
module.exports.conflictFixes = conflictFixes
module.exports.olderWaiting = olderWaiting
module.exports.HANDBACK_SLOTS = HANDBACK_SLOTS
module.exports.MAX_RERUN_ATTEMPT = MAX_RERUN_ATTEMPT
module.exports.runIdOf = runIdOf
module.exports.failedStep = failedStep

if (require.main === module) {
  const { execFileSync } = require('node:child_process')
  const [owner, repo] = (process.env.GITHUB_REPOSITORY || 'alexbelyeu/shooterCoaster').split('/')
  const api = async (route, params = {}) => {
    const [method, tmpl] = route.split(' ')
    if (method !== 'GET') throw new Error('dry run is read-only')
    const all = { owner, repo, ...params }
    const used = new Set()
    const path = tmpl.replace(/\{(\w+)\}/g, (_, k) => (used.add(k), encodeURIComponent(all[k])))
    const qs = Object.entries(all).filter(([k]) => !used.has(k)).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
    return JSON.parse(execFileSync('gh', ['api', qs ? `${path}?${qs}` : path], { encoding: 'utf8', maxBuffer: 64e6 }))
  }
  const log = { info: console.log, warning: (m) => console.log(`warning: ${m}`) }
  runGate({ api, event: 'schedule', payload: {}, owner, repo, dryRun: true, log }).catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
