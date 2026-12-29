import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import gate from './automerge.cjs'
import { recordLine } from './bundleGate.cjs'

const REPO = 'alexbelyeu/shootercoaster'
const SHA = 'abc1234def'
const pr = (number: number, over: Record<string, unknown> = {}) => ({
  number, state: 'open', draft: false, title: `PR ${number}`,
  labels: [{ name: 'agent:qa-approved' }],
  base: { ref: 'main' },
  head: { ref: `agent/${number}-x`, sha: `${SHA}${number}`, repo: { full_name: REPO } },
  ...over,
})
const verify = (status: string, conclusion: string | null = null, started_at = '2026-10-30T20:00:00Z', name = 'verify') =>
  ({ name, status, conclusion, started_at })
const green = verify('completed', 'success')

describe('decide', () => {
  it('merges an approved agent PR into main with verify green', () => {
    expect(gate.decide(pr(1), green, REPO).action).toBe('merge')
  })

  it('waits silently while verify runs, and ignores unapproved or closed PRs', () => {
    expect(gate.decide(pr(1), verify('in_progress'), REPO)).toEqual({ action: 'wait', reason: '`verify` is in progress' })
    expect(gate.decide(pr(1), verify('queued'), REPO).action).toBe('wait')
    expect(gate.decide(pr(1, { labels: [{ name: 'agent:needs-qa' }] }), green, REPO).action).toBe('ignore')
    expect(gate.decide(pr(1, { state: 'closed' }), green, REPO).action).toBe('ignore')
  })

  it('keeps every safety check and names the reason', () => {
    const skip = (p: object, v: object = green) => gate.decide(p, v, REPO)
    expect(skip(pr(1, { draft: true }))).toEqual({ action: 'skip', reason: 'the PR is a draft' })
    expect(skip(pr(1, { base: { ref: 'dev' } })).reason).toContain('`dev`')
    expect(skip(pr(1, { head: { ref: 'agent/1', sha: SHA, repo: { full_name: 'evil/fork' } } })).reason).toContain('fork')
    // Repo names are case-insensitive on GitHub (the API returns shooterCoaster).
    expect(skip(pr(1, { head: { ref: 'agent/1', sha: SHA, repo: { full_name: 'alexbelyeu/shooterCoaster' } } })).action).toBe('merge')
    // Alex's Claude sessions' branches merge too (2 Dec); a person's own branch still waits for them.
    expect(skip(pr(1, { head: { ref: 'claude/happy-dirac-ssxozp', sha: SHA, repo: { full_name: REPO } } })).action).toBe('merge')
    expect(skip(pr(1, { head: { ref: 'alex/try-something', sha: SHA, repo: { full_name: REPO } } })).reason).toContain('not an `agent/*` or `claude/*` branch')
    expect(skip(pr(1, { head: { ref: 'feature/x', sha: SHA, repo: { full_name: REPO } } })).reason).toContain('`feature/x`')
    expect(gate.decide(pr(1), undefined, REPO).reason).toContain('no `verify` check')
    expect(gate.decide(pr(1, { mergeable: false }), undefined, REPO).action).toBe('handback')
    expect(gate.decide(pr(1, { mergeable: null }), green, REPO).action).toBe('merge')
    expect(skip(pr(1, { draft: true, mergeable: false })).action).toBe('skip')
    expect(skip(pr(1), verify('completed', 'failure'))).toEqual({ action: 'skip', reason: '`verify` is failure on the head commit' })
  })
})

describe('candidate selection', () => {
  it('the sweep takes every open approved PR', () => {
    const open = [pr(5), pr(3, { labels: [{ name: 'agent:needs-qa' }] }), pr(2), pr(9, { labels: [] })]
    expect(gate.sweepNumbers(open)).toEqual([2, 5])
  })

  it('unions the CI lookups', () => {
    expect(gate.unionNumbers([{ number: 4 }], [], [{ number: 4 }, { number: 2 }])).toEqual([2, 4])
  })

  it('latestVerify takes the newest run', () => {
    const old = verify('completed', 'failure', '2026-10-30T19:00:00Z')
    expect(gate.latestVerify([old, green])).toBe(green)
  })

  it('latestVerify waits while the jobs verify needs run, before GitHub creates its check (#353)', () => {
    const shard = verify('in_progress', null, '2026-10-30T20:00:00Z', 'smoke (level3)')
    const portal = verify('in_progress', null, '2026-10-30T20:00:00Z', 'portal')
    const waiting = gate.latestVerify([verify('completed', 'success', '2026-10-30T20:00:00Z', 'unit + build'), shard])
    expect(gate.decide(pr(1), waiting, REPO)).toEqual({ action: 'wait', reason: '`verify` is waiting' })
    expect(gate.latestVerify([portal])).toBeUndefined()
    expect(gate.latestVerify([verify('completed', 'success', '2026-10-30T20:00:00Z', 'smoke (ui)')])).toBeUndefined()
    expect(gate.latestVerify([shard, green])).toMatchObject({ status: 'waiting' })
  })

  it('latestVerify waits while a re-run of the jobs verify needs runs, over the first attempt\'s red verify (#369)', () => {
    const red = verify('completed', 'failure', '2026-10-30T20:00:00Z')
    const rerun = verify('in_progress', null, '2026-10-30T21:00:00Z', 'smoke (level3)')
    expect(gate.latestVerify([red, rerun])).toMatchObject({ name: 'verify', status: 'waiting' })
    expect(gate.latestVerify([red, verify('completed', 'success', '2026-10-30T21:00:00Z', 'pacing (level3)')])).toMatchObject({ status: 'waiting' })
    expect(gate.latestVerify([red, verify('completed', 'success', '2026-10-30T19:00:00Z', 'smoke (level3)')])).toBe(red)
  })

  it('isVerifyNeed accepts exactly the jobs ci.yml\'s verify needs', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
    const needs = ci.match(/^  verify:\n(?:    .*\n)*?    needs: \[([^\]]+)\]/m)![1].split(',').map((s) => s.trim())
    // Job id -> its check's name, a matrix job's `${{ matrix.x }}` filled with a sample value.
    const names = Object.fromEntries([...ci.matchAll(/^  ([\w-]+):\n    name: (.+)$/gm)].map(([, id, name]) => [id, name.replace(/\$\{\{[^}]*\}\}/g, 'x')]))
    expect(needs.length).toBeGreaterThan(3)
    for (const id of needs) expect([id, gate.isVerifyNeed(names[id])]).toEqual([id, true])
    for (const id of Object.keys(names).filter((id) => !needs.includes(id))) expect([id, gate.isVerifyNeed(names[id])]).toEqual([id, false])
  })
})

describe('shouldComment', () => {
  const bot = (body: string, created_at: string) => ({ body, created_at, user: { type: 'Bot' } })
  const body = gate.skipComment('`verify` is failure on the head commit', SHA)

  it('says it once per reason and head', () => {
    expect(gate.shouldComment(body, [])).toBe(true)
    expect(gate.shouldComment(body, [bot(body, '2026-10-30T20:00:00Z')])).toBe(false)
    // Human comments in between don't matter; only the latest auto-merge comment does.
    expect(gate.shouldComment(body, [bot(body, '2026-10-30T20:00:00Z'), { body: 'hi', created_at: '2026-10-30T21:00:00Z', user: { type: 'User' } }])).toBe(false)
  })

  it('speaks again for a new head or a new reason', () => {
    const other = gate.failComment('Pull Request is not mergeable', SHA)
    expect(gate.shouldComment(body, [bot(body, '2026-10-30T20:00:00Z'), bot(other, '2026-10-30T20:10:00Z')])).toBe(true)
    expect(gate.shouldComment(gate.skipComment('`verify` is failure on the head commit', 'fff0000'), [bot(body, '2026-10-30T20:00:00Z')])).toBe(true)
  })
})

/** A fake REST API: open PRs, verify per head SHA, comments; records writes. `fail` names the error a write throws. */
function fakeApi(opts: {
  prs: ReturnType<typeof pr>[]; verify?: Record<string, object>; comments?: Record<number, object[]>; commitPrs?: object[]
  fail?: (route: string, params: Record<string, any>) => string | undefined; runAttempt?: number; jobs?: object[]
  /** Main's commits (newest first), and per head SHA the main and shared JS in KB its CI run recorded. */
  main?: { sha: string; commit: { message: string } }[]; bundles?: Record<string, { main: string; kb: number } | 'unreadable'>
}) {
  const writes: { route: string; params: Record<string, unknown> }[] = []
  const api = async (route: string, params: Record<string, any> = {}) => {
    if (route.startsWith('GET')) {
      if (route === 'GET /repos/{owner}/{repo}/pulls') {
        const head = params.head?.split(':')[1]
        return opts.prs.filter((p) => p.state === 'open' && (!head || p.head.ref === head))
      }
      if (route === 'GET /repos/{owner}/{repo}/pulls/{pull_number}') return opts.prs.find((p) => p.number === params.pull_number)
      if (route === 'GET /repos/{owner}/{repo}/commits/{commit_sha}/pulls') return opts.commitPrs ?? []
      if (route === 'GET /repos/{owner}/{repo}/commits/{ref}/check-runs') {
        const v = opts.verify?.[params.ref]
        const unit = opts.bundles?.[params.ref] && { ...verify('completed', 'success', '2026-10-30T19:50:00Z', 'unit + build'), id: params.ref }
        return { check_runs: [v, unit].filter(Boolean) }
      }
      if (route === 'GET /repos/{owner}/{repo}/check-runs/{check_run_id}/annotations') {
        const b = opts.bundles![params.check_run_id]
        if (b === 'unreadable') throw new Error('Server Error')
        const [, title, message] = /title=(.*?)::(.*)$/.exec(recordLine({ main: b.main, sizes: { shared: b.kb * 1024 }, ceilings: { shared: 500 * 1024 } }))!
        return [{ title, message }]
      }
      if (route === 'GET /repos/{owner}/{repo}/commits') return opts.main
      if (route === 'GET /repos/{owner}/{repo}/contents/{path}') {
        return { content: Buffer.from(JSON.stringify({ jsTotalGzipKB: 900, jsLargestChunkGzipKB: 260, startupJsGzipKB: 300, sharedJsGzipKB: 500 })).toString('base64') }
      }
      if (route === 'GET /repos/{owner}/{repo}/issues/{issue_number}/comments') return opts.comments?.[params.issue_number] ?? []
      if (route === 'GET /repos/{owner}/{repo}/branches/{branch}') return { commit: { sha: 'main000999' } }
      if (route === 'GET /repos/{owner}/{repo}/actions/runs/{run_id}') return { id: params.run_id, run_attempt: opts.runAttempt ?? 1 }
      if (route === 'GET /repos/{owner}/{repo}/actions/runs/{run_id}/jobs') return { jobs: opts.jobs ?? [] }
      throw new Error(`unexpected ${route}`)
    }
    writes.push({ route, params })
    const error = opts.fail?.(route, params)
    if (error) throw new Error(error)
    return {}
  }
  const warnings: string[] = []
  const log = { info: () => {}, warning: (m: string) => warnings.push(m) }
  return { api, writes, warnings, log, prs: opts.prs }
}

const run = (f: ReturnType<typeof fakeApi>, event: string, payload: object = {}, dryRun = false) =>
  gate.runGate({ api: f.api, event, payload, owner: 'alexbelyeu', repo: 'shootercoaster', dryRun, log: f.log })

describe('runGate', () => {
  it('the sweep merges an approved PR with verify green and dispatches CI on main', async () => {
    const f = fakeApi({
      prs: [pr(234), pr(240, { labels: [{ name: 'agent:needs-qa' }] }), pr(241)],
      verify: { [`${SHA}234`]: green, [`${SHA}240`]: green, [`${SHA}241`]: verify('in_progress') },
    })
    const res = await run(f, 'schedule')
    expect(res.numbers).toEqual([234, 241])
    expect(res.merged).toEqual([234])
    expect(f.writes.map((w) => w.route)).toEqual([
      'PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge',
      'POST /repos/{owner}/{repo}/actions/workflows/{workflow_id}/dispatches',
    ])
    expect(f.writes[0].params).toMatchObject({ pull_number: 234, sha: `${SHA}234`, merge_method: 'squash', commit_title: 'PR 234 (#234)' })
    expect(f.writes[1].params).toMatchObject({ workflow_id: 'ci.yml', ref: 'main', inputs: { merged: '#234 (main000)' } })
    expect(res.lines).toEqual([`#234: merged (abc1234): no bundle record`, `#241: waiting: \`verify\` is in progress (abc1234)`])
  })

  it('after CI, finds the PR by branch when the commit lookup comes back empty (#234)', async () => {
    const f = fakeApi({ prs: [pr(234)], verify: { [`${SHA}234`]: green }, commitPrs: [] })
    const payload = { workflow_run: { id: 1, head_branch: 'agent/234-x', head_sha: `${SHA}234`, pull_requests: [] } }
    expect((await run(f, 'workflow_run', payload)).merged).toEqual([234])
    expect(f.warnings).toEqual([])
  })

  it('warns visibly when CI on an agent branch maps to no PR', async () => {
    const f = fakeApi({ prs: [] })
    await run(f, 'workflow_run', { workflow_run: { id: 7, head_branch: 'agent/9-x', head_sha: SHA, pull_requests: [] } })
    expect(f.warnings[0]).toContain('no open PR found')
    const main = fakeApi({ prs: [] })
    await run(main, 'workflow_run', { workflow_run: { id: 8, head_branch: 'main', head_sha: SHA, pull_requests: [] } })
    expect(main.warnings).toEqual([])
  })

  it('comments a skip on an approved PR once, never while verify runs', async () => {
    const red = fakeApi({ prs: [pr(7)], verify: { [`${SHA}7`]: verify('completed', 'failure') } })
    await run(red, 'schedule')
    expect(red.writes).toHaveLength(1)
    expect(red.writes[0].params.body).toMatch(/^Auto-merge skipped: `verify` is failure on the head commit\.\nHead: `abc1234def7`/)

    const again = fakeApi({
      prs: [pr(7)], verify: { [`${SHA}7`]: verify('completed', 'failure') },
      comments: { 7: [{ body: red.writes[0].params.body, created_at: '2026-10-30T20:00:00Z', user: { type: 'Bot' } }] },
    })
    await run(again, 'schedule')
    expect(again.writes).toEqual([])

    const running = fakeApi({ prs: [pr(7)], verify: { [`${SHA}7`]: verify('queued') } })
    await run(running, 'schedule')
    expect(running.writes).toEqual([])
  })

  it('re-runs the CI run of a cancelled verify, at most twice, then says so (#1771)', async () => {
    const cancelled = { ...verify('completed', 'cancelled'), details_url: 'https://github.com/o/r/actions/runs/4794/job/1470' }
    expect(gate.decide(pr(7), cancelled, REPO).action).toBe('rerun')
    expect(gate.runIdOf(cancelled)).toBe(4794)
    expect(gate.runIdOf(verify('completed', 'cancelled'))).toBeNull()

    const first = fakeApi({ prs: [pr(7)], verify: { [`${SHA}7`]: cancelled } })
    const res = await run(first, 'schedule')
    expect(first.writes).toEqual([{ route: 'POST /repos/{owner}/{repo}/actions/runs/{run_id}/rerun-failed-jobs', params: { run_id: 4794 } }])
    expect(res.lines).toEqual(['#7: re-ran CI run 4794 (attempt 2): `verify` was cancelled (abc1234)'])

    const dry = fakeApi({ prs: [pr(7)], verify: { [`${SHA}7`]: cancelled } })
    await run(dry, 'schedule', {}, true)
    expect(dry.writes).toEqual([])

    const second = fakeApi({ prs: [pr(7)], verify: { [`${SHA}7`]: cancelled }, runAttempt: gate.MAX_RERUN_ATTEMPT })
    await run(second, 'schedule')
    expect(second.writes.map((w) => w.route)).toEqual(['POST /repos/{owner}/{repo}/actions/runs/{run_id}/rerun-failed-jobs'])

    const spent = fakeApi({ prs: [pr(7)], verify: { [`${SHA}7`]: cancelled }, runAttempt: gate.MAX_RERUN_ATTEMPT + 1 })
    await run(spent, 'schedule')
    expect(spent.writes).toHaveLength(1)
    expect(spent.writes[0].params.body).toMatch(/^Auto-merge skipped: `verify` was cancelled on the head commit, and CI has already been re-run 2 times\./)
  })

  it('does not re-run a cancelled verify whose run has a failed step, and names the step (#1849)', async () => {
    const cancelled = { ...verify('completed', 'cancelled'), details_url: 'https://github.com/o/r/actions/runs/4794/job/1470' }
    // #1841: the bundle budget step failed, the job and the rest of the run read cancelled.
    const jobs = [
      { name: 'smoke (level1)', conclusion: 'cancelled', steps: [{ name: 'Smoke', conclusion: 'cancelled' }] },
      { name: 'unit + build', conclusion: 'cancelled', steps: [{ name: 'Unit tests', conclusion: 'success' }, { name: 'Bundle budget', conclusion: 'failure' }] },
    ]
    expect(gate.failedStep(jobs)).toEqual({ job: 'unit + build', step: 'Bundle budget' })
    expect(gate.failedStep([{ name: 'lint', conclusion: 'failure', steps: [] }])).toEqual({ job: 'lint', step: null })
    expect(gate.failedStep([jobs[0]])).toBeNull()

    const f = fakeApi({ prs: [pr(7)], verify: { [`${SHA}7`]: cancelled }, jobs })
    const res = await run(f, 'schedule')
    expect(f.writes).toHaveLength(1)
    expect(f.writes[0].route).toBe('POST /repos/{owner}/{repo}/issues/{issue_number}/comments')
    expect(f.writes[0].params.body).toMatch(/^Auto-merge skipped: `verify` was cancelled after `unit \+ build` failed at `Bundle budget` on the head commit; a re-run fails the same way/)
    expect(res.lines[0]).toMatch(/^#7: skipped: `verify` was cancelled after `unit \+ build` failed at `Bundle budget`/)
  })

  const MERGE = 'PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge'
  const ADD_LABEL = 'POST /repos/{owner}/{repo}/issues/{issue_number}/labels'
  const REMOVE_LABEL = 'DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}'
  const COMMENT = 'POST /repos/{owner}/{repo}/issues/{issue_number}/comments'
  const botSaid = (number: number, body: string) => ({ [number]: [{ body, created_at: '2026-10-30T20:00:00Z', user: { type: 'Bot' } }] })

  it('hands a conflicting PR back to Fix, then says nothing on the next sweep (#299)', async () => {
    const f = fakeApi({
      prs: [pr(7), pr(8)], verify: { [`${SHA}7`]: green, [`${SHA}8`]: green },
      fail: (route, p) => (route === MERGE && p.pull_number === 7 ? 'Pull Request is not mergeable' : undefined),
    })
    const res = await run(f, 'schedule')
    expect(res.merged).toEqual([8])
    const on7 = f.writes.filter((w) => w.params.issue_number === 7)
    expect(on7.map((w) => w.route)).toEqual([COMMENT, ADD_LABEL, REMOVE_LABEL])
    expect(on7[1].params.labels).toEqual(['agent:changes-requested', 'agent:conflict'])
    expect(on7[2].params.name).toBe('agent:qa-approved')
    expect(on7[0].params.body).toBe(gate.handbackComment(`${SHA}7`))
    expect(on7[0].params.body).toMatch(/^Auto-merge failed: this branch conflicts with `main`\.\nHead: `abc1234def7`\. Merge conflict only; full review passed/)
    expect(res.lines).toContain('#7: handed back to Fix: it conflicts with main (abc1234)')

    const later = fakeApi({
      prs: [pr(7, { labels: [{ name: 'agent:changes-requested' }], mergeable: false })],
      verify: { [`${SHA}7`]: green }, comments: botSaid(7, on7[0].params.body),
    })
    expect((await run(later, 'schedule')).numbers).toEqual([])
    await run(later, 'pull_request', { pull_request: { number: 7 } })
    expect(later.writes).toEqual([])
  })

  it('hands back at most two conflicting PRs at a time; the rest wait approved and labelled, silently', async () => {
    const inFix = pr(3, { labels: [{ name: 'agent:changes-requested' }, { name: 'agent:conflict' }] })
    const conflicting = [pr(7, { mergeable: false }), pr(8, { mergeable: false })]
    const f = fakeApi({ prs: [inFix, ...conflicting], verify: { [`${SHA}7`]: green, [`${SHA}8`]: green } })
    const res = await run(f, 'schedule')
    expect(f.writes.filter((w) => w.params.issue_number === 7).map((w) => w.route)).toEqual([COMMENT, ADD_LABEL, REMOVE_LABEL])
    const on8 = f.writes.filter((w) => w.params.issue_number === 8)
    expect(on8.map((w) => [w.route, w.params.labels])).toEqual([[ADD_LABEL, ['agent:merge-waiting']]])
    expect(res.lines.find((l) => l.startsWith('#8:'))).toMatch(/^#8: waiting: it conflicts with main, and 2 conflict fixes are in progress/)
  })

  it('counts only conflict fixes on branches Fix takes; a stale agent:conflict on a claude/* PR holds no slot', () => {
    const stale = pr(9, { labels: [{ name: 'agent:changes-requested' }, { name: 'agent:conflict' }], head: { ref: 'claude/x', sha: 'a' } })
    const live = pr(3, { labels: [{ name: 'agent:changes-requested' }, { name: 'agent:conflict' }] })
    const reviewing = pr(4, { labels: [{ name: 'agent:needs-qa' }, { name: 'agent:conflict' }] })
    expect(gate.conflictFixes([stale, live, reviewing])).toEqual([3])
  })

  it("never hands back a conflicting approved claude/* branch: Fix doesn't take it, so it waits for its owner", async () => {
    const own = pr(7, { mergeable: false, head: { ref: 'claude/x', sha: `${SHA}7`, repo: { full_name: REPO } } })
    const f = fakeApi({ prs: [own], verify: { [`${SHA}7`]: green } })
    const res = await run(f, 'schedule')
    expect(f.writes.map((w) => [w.route, w.params.labels])).toEqual([[ADD_LABEL, ['agent:merge-waiting']]])
    expect(res.lines.find((l) => l.startsWith('#7:'))).toMatch(/isn't one Fix takes/)
  })

  it('a freed slot goes to the oldest waiting PR first', async () => {
    const waiting = pr(5, { mergeable: false, labels: [{ name: 'agent:qa-approved' }, { name: 'agent:merge-waiting' }] })
    const newer = pr(9, { mergeable: false })
    const f = fakeApi({ prs: [waiting, newer], verify: { [`${SHA}5`]: green, [`${SHA}9`]: green } })
    // A CI run on #9 alone: #5 waits older, so #9 waits too.
    expect(gate.olderWaiting([waiting, newer], 9)).toEqual([5])
    const res = await run(f, 'schedule')
    expect(f.writes.filter((w) => w.params.issue_number === 5).map((w) => w.route)).toEqual([COMMENT, ADD_LABEL, REMOVE_LABEL, REMOVE_LABEL])
    expect(res.lines.find((l) => l.startsWith('#5:'))).toMatch(/handed back to Fix/)
    expect(res.lines.find((l) => l.startsWith('#9:'))).toMatch(/handed back to Fix/)
  })

  it('an approved PR sheds agent:conflict and, once it no longer conflicts, agent:merge-waiting', async () => {
    const back = pr(6, { labels: [{ name: 'agent:qa-approved' }, { name: 'agent:conflict' }, { name: 'agent:merge-waiting' }] })
    const f = fakeApi({ prs: [back], verify: { [`${SHA}6`]: verify('in_progress') } })
    await run(f, 'schedule')
    expect(f.writes.map((w) => [w.route, w.params.name])).toEqual([[REMOVE_LABEL, 'agent:conflict'], [REMOVE_LABEL, 'agent:merge-waiting']])
  })

  it('a merge another run just made is noted, not handed back or commented on (#1568)', async () => {
    const f = fakeApi({
      prs: [pr(7)], verify: { [`${SHA}7`]: green },
      fail: (route, p) => {
        if (route !== MERGE) return undefined
        Object.assign(f.prs[0], { state: 'closed', merged: true })
        return 'Pull Request is not mergeable'
      },
    })
    const res = await run(f, 'schedule')
    expect(res.merged).toEqual([])
    expect(f.writes.map((w) => w.route)).toEqual([MERGE])
    expect(res.lines).toContain('#7: not merged here: already merged since this run read it (abc1234)')
  })

  it('a merge refused because QA\'s label went meanwhile says nothing', async () => {
    const f = fakeApi({
      prs: [pr(7)], verify: { [`${SHA}7`]: green },
      fail: (route) => {
        if (route !== MERGE) return undefined
        f.prs[0].labels = [{ name: 'agent:needs-qa' }]
        return 'Head branch was modified. Review and try the merge again.'
      },
    })
    const res = await run(f, 'schedule')
    expect(f.writes.map((w) => w.route)).toEqual([MERGE])
    expect(res.lines).toContain('#7: not merged here: it changed since this run read it (abc1234)')
  })

  it('hands back on either wording of the merge API\'s conflict answer', async () => {
    expect(gate.isConflictError('Pull Request is not mergeable')).toBe(true)
    expect(gate.isConflictError('Pull Request has merge conflicts')).toBe(true)
    expect(gate.isConflictError('Head branch was modified. Review and try the merge again.')).toBe(false)
    const f = fakeApi({
      prs: [pr(7)], verify: { [`${SHA}7`]: green },
      fail: (route) => (route === MERGE ? 'Pull Request has merge conflicts' : undefined),
    })
    await run(f, 'schedule')
    expect(f.writes.map((w) => w.route)).toEqual([MERGE, COMMENT, ADD_LABEL, REMOVE_LABEL])
  })

  it('hands back a PR GitHub already marks conflicting without waiting for verify', async () => {
    const f = fakeApi({ prs: [pr(7, { mergeable: false })] })
    await run(f, 'schedule')
    expect(f.writes.map((w) => w.route)).toEqual([COMMENT, ADD_LABEL, REMOVE_LABEL])
  })

  it('when a label call fails the PR stays approved, and the retry swaps labels without a second comment', async () => {
    const f = fakeApi({ prs: [pr(7, { mergeable: false })], fail: (route) => (route === ADD_LABEL ? 'boom' : undefined) })
    await run(f, 'schedule')
    expect(f.writes.map((w) => w.route)).toEqual([COMMENT, ADD_LABEL])
    const retry = fakeApi({ prs: [pr(7, { mergeable: false })], comments: botSaid(7, f.writes[0].params.body as string) })
    await run(retry, 'schedule')
    expect(retry.writes.map((w) => w.route)).toEqual([ADD_LABEL, REMOVE_LABEL])
  })

  it('any other merge failure keeps the PR approved and comments once', async () => {
    const f = fakeApi({ prs: [pr(7)], verify: { [`${SHA}7`]: green }, fail: (route) => (route === MERGE ? 'Base branch was modified' : undefined) })
    const res = await run(f, 'schedule')
    expect(res.merged).toEqual([])
    expect(f.writes.map((w) => w.route)).toEqual([MERGE, COMMENT])
    expect(f.writes[1].params.body).toMatch(/^Auto-merge failed: Base branch was modified\nHead: `abc1234def7`\. Retried/)
    expect(f.writes.some((w) => w.route.includes('dispatches'))).toBe(false)
  })

  it('an API error on one PR is logged, later PRs still run and CI is still dispatched (#241)', async () => {
    const f = fakeApi({
      prs: [pr(1), pr(2, { draft: true }), pr(3)], verify: { [`${SHA}1`]: green, [`${SHA}2`]: green, [`${SHA}3`]: green },
      fail: (route, p) => (route === COMMENT && p.issue_number === 2 ? 'Resource not accessible by integration' : undefined),
    })
    const res = await run(f, 'schedule')
    expect(res.merged).toEqual([1, 3])
    expect(res.lines).toContain('#2: error: Resource not accessible by integration')
    expect(f.warnings).toEqual(['#2: error — Resource not accessible by integration'])
    expect(f.writes.at(-1)).toMatchObject({
      route: 'POST /repos/{owner}/{repo}/actions/workflows/{workflow_id}/dispatches',
      params: { workflow_id: 'ci.yml', ref: 'main', inputs: { merged: '#1, #3 (main000)' } },
    })
  })

  it('a dry run writes nothing', async () => {
    const f = fakeApi({ prs: [pr(1), pr(2, { draft: true }), pr(3, { mergeable: false })], verify: { [`${SHA}1`]: green, [`${SHA}2`]: green } })
    const res = await run(f, 'workflow_dispatch', { inputs: { dry_run: 'true' } }, true)
    expect(f.writes).toEqual([])
    expect(res.lines[0]).toBe('#1: [dry run] would merge (abc1234): no bundle record')
    expect(res.lines[2]).toBe('#3: [dry run] would hand back to Fix: it conflicts with main (abc1234)')
  })
})

describe('the bundle budget on today\'s main (#3023)', () => {
  // Main was 498 KB of shared JS at `m0`; #1 merged since. #2 and #3 were built on `m0`.
  const history = [{ sha: 'm1', commit: { message: 'feat: one (#1)\n\nbody' } }, { sha: 'm0', commit: { message: 'feat: zero (#9)' } }]
  const setup = (two: number, over: Partial<Parameters<typeof fakeApi>[0]> = {}) => fakeApi({
    prs: [pr(1, { state: 'closed' }), pr(2)], verify: { [`${SHA}2`]: green }, main: history,
    bundles: { m0: { main: 'm0', kb: 498 }, [`${SHA}1`]: { main: 'm0', kb: 499.5 }, [`${SHA}2`]: { main: 'm0', kb: two } }, ...over,
  })
  const bot = (body: string) => ({ user: { type: 'Bot' }, body, created_at: '2026-12-29T08:00:00Z' })
  const sentBack = (sha: string) => bot(gate.budgetComment([], sha, true))
  const labelled = (f: ReturnType<typeof fakeApi>) => f.writes.filter((w) => w.route.includes('/labels')).map((w) => w.params.labels ?? w.params.name)

  it('merges a PR that still fits with what merged since', async () => {
    const res = await run(setup(498.3), 'schedule')
    expect(res.merged).toEqual([2])
    expect(res.lines[0]).toBe("#2: merged (abc1234): bundle fits today's main")
  })

  it('hands back one that does not, with the figures and why, and a repeat says nothing twice', async () => {
    const f = setup(499.8)
    expect((await run(f, 'schedule')).merged).toEqual([])
    const body = f.writes[0].params.body as string
    expect(body).toMatch(/^Auto-merge failed: over the bundle budget on today's `main`\./)
    expect(body).toContain('- shared JS: about 501.30 KB gz, budget 500.00 KB (this PR adds 1.80 KB; `main` changed by 1.50 KB')
    expect(body).toContain('not a CI re-run')
    expect(labelled(f)).toEqual([['agent:changes-requested'], 'agent:qa-approved'])

    const again = setup(499.8, { comments: { 2: [bot(body)] } })
    await run(again, 'schedule')
    expect(again.writes.some((w) => w.route.endsWith('/comments'))).toBe(false)
    expect(labelled(again)).toEqual([['agent:changes-requested'], 'agent:qa-approved'])
  })

  it('merges after two hand-backs of earlier heads, so it can never strand a PR', async () => {
    const res = (heads: string[]) => run(setup(499.8, { comments: { 2: heads.map(sentBack) } }), 'schedule')
    expect((await res(['aaa'])).merged).toEqual([])
    expect((await res(['aaa', 'aaa', `${SHA}2`])).merged).toEqual([])
    expect((await res(['aaa', 'bbb'])).merged).toEqual([2])
  })

  it('merges on a missing or unreadable record, its own or main\'s', async () => {
    const own = { main: 'm0', kb: 499.8 }
    for (const bundles of [{}, { [`${SHA}2`]: 'unreadable' as const }, { [`${SHA}2`]: own }, { [`${SHA}2`]: own, m0: 'unreadable' as const }, { [`${SHA}2`]: { main: 'gone', kb: 499.8 }, m0: { main: 'm0', kb: 498 } }]) {
      expect((await run(setup(0, { bundles }), 'schedule')).merged).toEqual([2])
    }
  })

  it("holds a claude/* PR for its owner: one comment, approval kept", async () => {
    const f = setup(499.8, { prs: [pr(1, { state: 'closed' }), pr(2, { head: { ref: 'claude/x', sha: `${SHA}2`, repo: { full_name: REPO } } })] })
    expect((await run(f, 'schedule')).lines[0]).toContain('held for its owner')
    expect(f.writes.map((w) => w.route)).toEqual(['POST /repos/{owner}/{repo}/issues/{issue_number}/comments'])
    expect(f.writes[0].params.body).toContain('its owner merges `main`')
  })

  it('a dry run prints the decision and writes nothing', async () => {
    const f = setup(499.8)
    const res = await run(f, 'schedule', {}, true)
    expect(res.lines[0]).toMatch(/^#2: \[dry run\] would hand back to Fix: over the bundle budget on today's main: shared JS: about 501\.30 KB/)
    expect(f.writes).toEqual([])
  })
})

const qa = (body: string, created_at: string, author_association = 'OWNER') => ({ body, created_at, author_association })
const approved = (sha: string, at = '2026-12-01T16:29:00Z') => qa(`QA: approved\n\nReviewed head \`${sha}\`\n\n- fine`, at)

describe('approvedHead', () => {
  it("reads the latest QA decision's reviewed head, only when it approves", () => {
    expect(gate.approvedHead([])).toBeNull()
    expect(gate.approvedHead([approved('BC310E96')])).toBe('bc310e96')
    const sentBack = qa('QA: changes requested\n\nReviewed head `cccccccc`', '2026-12-01T17:00:00Z')
    expect(gate.approvedHead([approved('aaaaaaaa'), sentBack])).toBeNull()
    expect(gate.approvedHead([sentBack, approved('bbbbbbbb', '2026-12-01T18:00:00Z')])).toBe('bbbbbbbb')
    expect(gate.approvedHead([approved('aaaaaaaa'), qa('Some note', '2026-12-01T19:00:00Z')])).toBe('aaaaaaaa')
  })

  it('ignores a decision by someone outside the repo and an approval with no head', () => {
    expect(gate.approvedHead([qa('QA: approved\n\nReviewed head `aaaaaaaa`', '2026-12-01T16:00:00Z', 'NONE')])).toBeNull()
    expect(gate.approvedHead([qa('QA: approved (light re-review)', '2026-12-01T16:00:00Z')])).toBeNull()
  })

  it('an approval covers the head it names, full or abbreviated', () => {
    const head = 'bc310e96aa11bb22cc33dd44ee55ff6677889900'
    expect(gate.approvalCovers('bc310e96', head)).toBe(true)
    expect(gate.approvalCovers(head, head)).toBe(true)
    expect(gate.approvalCovers('bc310e97', head)).toBe(false)
    expect(gate.approvalCovers(null, head)).toBe(false)
  })
})

describe('revokeOnPush', () => {
  const X = 'bc310e96aa11bb22cc33dd44ee55ff6677889900'
  const Y = 'd00d1e5500000000000000000000000000000000'
  const revoke = (f: ReturnType<typeof fakeApi>) =>
    gate.revokeOnPush({ api: f.api, payload: { pull_request: { number: 1298 } }, log: f.log })

  it('keeps an approval of the pushed head that landed before the job ran (#1329)', async () => {
    const f = fakeApi({ prs: [pr(1298, { head: { ref: 'agent/1298-x', sha: X } })], comments: { 1298: [approved(X.slice(0, 8))] } })
    expect(await revoke(f)).toContain('approval kept')
    expect(f.writes).toEqual([])
  })

  it('revokes an approval of an earlier head when a new head is pushed', async () => {
    const f = fakeApi({ prs: [pr(1298, { head: { ref: 'agent/1298-x', sha: Y } })], comments: { 1298: [approved(X)] } })
    expect(await revoke(f)).toContain('approval revoked')
    expect(f.writes.map((w) => w.route)).toEqual([
      'DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}',
      'POST /repos/{owner}/{repo}/issues/{issue_number}/labels',
      'POST /repos/{owner}/{repo}/issues/{issue_number}/comments',
    ])
    expect(f.writes[0].params).toMatchObject({ issue_number: 1298, name: 'agent:qa-approved' })
    expect(f.writes[1].params).toMatchObject({ labels: ['agent:needs-qa'] })
  })

  it('revokes when no approval comment names a head, and does nothing on an unapproved PR', async () => {
    const none = fakeApi({ prs: [pr(1298)] })
    await revoke(none)
    expect(none.writes).toHaveLength(3)
    const unapproved = fakeApi({ prs: [pr(1298, { labels: [{ name: 'agent:needs-qa' }] })], comments: { 1298: [] } })
    expect(await revoke(unapproved)).toContain('nothing to revoke')
    expect(unapproved.writes).toEqual([])
  })
})

describe('automerge.yml', () => {
  const yml = readFileSync(new URL('../.github/workflows/automerge.yml', import.meta.url), 'utf8')
  const mergeJob = yml.slice(yml.indexOf('\n  merge:'))
  const mergeIf = mergeJob.slice(0, mergeJob.indexOf('runs-on:'))

  it('runs the merge job after every completed CI run, whatever its conclusion (#390)', () => {
    // decide() gates on the head's `verify` alone: a red `portal` must not skip the run.
    expect(yml).toMatch(/workflow_run:\s*\n\s*workflows: \[CI\]\s*\n\s*types: \[completed\]/)
    expect(mergeIf).toMatch(/github\.event_name == 'workflow_run' \|\|/)
    expect(mergeIf).not.toMatch(/conclusion/)
  })

  it('no concurrency group: a newer pending merge job would cancel the one waiting for a runner (#1568)', () => {
    expect(yml.replace(/^\s*#.*$/gm, '')).not.toMatch(/concurrency:/)
  })

  it('both jobs check out the script and the module it requires', () => {
    const files = [...yml.matchAll(/sparse-checkout: \|\n((?: {12}\S+\n)+)/g)].map((m) => m[1].trim().split(/\s+/))
    expect(files).toEqual(Array(2).fill(['scripts/automerge.cjs', 'scripts/bundleGate.cjs']))
  })

  it('revoke-on-push runs the tested revoke() from the script, not inline logic (#1329)', () => {
    const job = yml.slice(yml.indexOf('\n  revoke-on-push:'), yml.indexOf('\n  merge:'))
    expect(job).toMatch(/const \{ revoke \} = require\(.*scripts\/automerge\.cjs`\)\s*\n\s*await revoke\(\{ github, context, core \}\)/)
  })
})
