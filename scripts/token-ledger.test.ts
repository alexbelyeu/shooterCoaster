import { describe, expect, it } from 'vitest'
import usage from './run-usage.cjs'
import status from './studio-status.cjs'

const line = (o: object) => JSON.stringify(o)
const assistant = (id: string, req: string, usage: object, model = 'claude-opus-x', timestamp = '2026-10-24T10:00:00Z') =>
  line({ type: 'assistant', requestId: req, timestamp, message: { id, model, usage } })

describe('run-usage summarize', () => {
  it('counts a streamed message once and sums main + subagent transcripts per model', () => {
    const u = { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 5 }
    const main = [
      line({ type: 'user', timestamp: '2026-10-24T09:58:00Z' }),
      assistant('m1', 'r1', u), // one line per content block, same usage
      assistant('m1', 'r1', u),
      assistant('m2', 'r2', { ...u, output_tokens: 20 }, 'claude-opus-x', '2026-10-24T10:10:00Z'),
      assistant('m3', 'r3', u, '<synthetic>'),
      'not json',
    ].join('\n')
    const sub = assistant('s1', 'r9', u, 'claude-sonnet-x', '2026-10-24T10:05:00Z')
    const s = usage.summarize([{ text: main, subagent: false }, { text: sub, subagent: true }])

    expect(s.turns).toBe(3)
    expect(s.output).toBe(30)
    expect(s.cacheRead).toBe(3000)
    expect(s.models['claude-opus-x'].turns).toBe(2)
    expect(s.models['claude-sonnet-x'].turns).toBe(1)
    expect(s.subagents).toBe(1)
    expect(s.minutes).toBe(12)
    // input + output + 1.25 × cache writes + 0.1 × cache reads
    expect(s.weighted).toBe(30 + 30 + 375 + 300)
  })

  it('diagnoses cache misses by cause, compactions, peak context and heavy tool results', () => {
    const at = (min: number) => `2026-10-24T10:${String(min).padStart(2, '0')}:00Z`
    const turn = (id: string, min: number, write: number, read: number, tool?: object) =>
      line({
        type: 'assistant', requestId: `r${id}`, timestamp: at(min),
        message: { id, model: 'claude-opus-x', usage: { input_tokens: 5, cache_creation_input_tokens: write, cache_read_input_tokens: read, output_tokens: 10 }, content: tool ? [tool] : [] },
      })
    const bash = (id: string, command: string) => ({ type: 'tool_use', id, name: 'Bash', input: { command } })
    const result = (id: string, content: unknown) =>
      line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content }] } })
    const main = [
      turn('a', 0, 30_000, 0, bash('t1', 'npm ci')), // start: expected
      result('t1', 'x'.repeat(5000)),
      turn('b', 1, 2_000, 30_000, bash('t2', 'npm run verify')), // normal append
      result('t2', [{ type: 'text', text: 'y'.repeat(9000) }, { type: 'image' }]),
      turn('c', 20, 40_000, 1_000), // 19 min after the last turn: cache expired
      line({ type: 'system', subtype: 'compact_boundary' }),
      line({ type: 'user', isCompactSummary: true }),
      turn('d', 21, 25_000, 3_000), // first turn after compaction
      turn('d', 21, 25_000, 3_000), // same message streamed again: counted once
    ].join('\n')
    const sub = turn('s', 22, 21_000, 100) // a subagent's first turn: start
    const d = usage.diagnose([{ text: main, subagent: false }, { text: sub, subagent: true }])

    expect(d.compactions).toBe(1)
    expect(d.misses).toBe(2)
    expect(d.causes).toEqual({ idle: 1, compaction: 1 })
    expect(d.missTokens).toBe(65_000)
    expect(d.topMisses[0]).toMatchObject({ cause: 'idle', tokens: 40_000, gapMin: 19, after: 'Bash: npm run verify' })
    expect(d.peakContext).toBe(41_005)
    expect(d.images).toBe(1)
    expect(d.resultChars).toBe(14_000)
    expect(d.heaviest[0]).toMatchObject({ tool: 'Bash: npm run verify', chars: 9000, images: 1 })
    // main: 4 distinct turns (the streamed repeat counted once); 5 + 10 + 1.25 × writes + 0.1 × reads each
    expect(d.agents).toEqual([
      { agent: 0, weighted: Math.round(4 * 15 + 1.25 * 97_000 + 0.1 * 34_000), turns: 4, peakContext: 41_005 },
      { agent: 1, weighted: Math.round(15 + 1.25 * 21_000 + 0.1 * 100), turns: 1, peakContext: 21_105 },
    ])
  })

  it('adds the diagnosis to the ledger line when present', () => {
    const entry = { v: 1, role: 'builders', ref: '#1', weighted: 2_000_000, turns: 10, subagents: 2, minutes: 30,
      diag: { peakContext: 180_000, compactions: 2, misses: 7, missTokens: 900_000 } }
    expect(usage.ledgerComment(entry).split('\n')[0]).toContain('peak ctx 180k · 2 compactions · 7 cache misses (~900k)')
  })

  it('--self reports the last turn\'s context and says when a run is over the builder budget', () => {
    const turn = (id: string, read: number) =>
      assistant(id, id, { input_tokens: 1, cache_creation_input_tokens: 999, cache_read_input_tokens: read, output_tokens: 0 })
    const small = usage.selfCheck([turn('a', 50_000), turn('b', 120_000)].join('\n'))
    expect(small).toMatchObject({ context: 121_000, turns: 2, over: false, wrapUp: false })
    expect(small.line).toBe('context 121k · 2 turns · ~20k weighted so far · within budget')

    const near = usage.selfCheck([turn('a', 50_000), turn('b', 160_000)].join('\n'))
    expect(near).toMatchObject({ context: 161_000, over: false, wrapUp: true })
    expect(near.line).toContain('WRAP UP (context over 150k)')

    const big = usage.selfCheck([turn('a', 120_000), turn('b', 240_000)].join('\n'))
    expect(big.over).toBe(true)
    expect(big.line).toContain('OVER BUDGET (context over 200k)')
    expect(usage.selfCheck(turn('a', 1_000), { context: 200_000, weighted: 100 }).line).toContain('over 100 weighted')
  })

  it('--self names the idle cache misses, so a builder sees them while it can still stop', () => {
    const turn = (id: string, timestamp: string, write: number) =>
      JSON.stringify({ type: 'assistant', timestamp, requestId: id, message: { id, usage: { cache_creation_input_tokens: write, cache_read_input_tokens: 0 } } })
    const text = [turn('a', '2026-12-25T10:00:00Z', 30_000), turn('b', '2026-12-25T10:06:00Z', 40_000)].join('\n')
    expect(usage.selfCheck(text).line).toContain('cache misses: 1 (40k tokens paid again), 1 after 5+ min')
  })

  it('--turn-start is when the message whose Bash call is still running was sent', () => {
    const call = (id: string, sec: number, tool: string, name = 'Bash') =>
      JSON.stringify({ type: 'assistant', timestamp: new Date(sec * 1000).toISOString(), message: { id, content: [{ type: 'tool_use', name, id: tool }] } })
    const result = (tool: string) => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: tool }] } })
    const message = [call('m1', 100, 't0'), result('t0'), call('m2', 200, 't1'), call('m2', 204, 't2')]
    expect(usage.turnStart([...message, result('t1')].join('\n'))).toBe(200_000)
    expect(usage.turnStart([...message, result('t1'), result('t2')].join('\n'))).toBeNull()
    expect(usage.turnStart(call('m3', 300, 't3', 'Agent'))).toBeNull()
    expect(usage.turnStart('')).toBeNull()
  })

  it('names the command behind a cd or a variable, not its scratchpad path (#2893)', () => {
    const named = (command: string) => usage.describeTool({ name: 'Bash', input: { command } })
    expect(named('S=/tmp/claude-0/scratchpad\ncd $S && node shots.mjs --level 4')).toBe('Bash: node shots.mjs --level 4')
    expect(named('S=/tmp/x; cd /w; bash scripts/quiet.sh npm test')).toBe('Bash: bash scripts/quiet.sh npm test')
    expect(named('export A="b c" && SC_CHROME=$(scripts/ensure-browser.sh) node e2e/smoke.mjs')).toBe('Bash: node e2e/smoke.mjs')
    expect(named('S=/tmp/x')).toBe('Bash: S=/tmp/x')
  })

  it("finds a worktree builder's transcript after it has cd'ed out of the worktree (#2893)", () => {
    const session = { id: 's', main: '/p/s.jsonl', subagents: ['/p/s/subagents/agent-a1.jsonl', '/p/s/subagents/agent-b2.jsonl'] }
    expect(usage.findSelf(session, ['/tmp/scratchpad', '/repo/.claude/worktrees/agent-b2/scripts'])).toBe(session.subagents[1])
    expect(usage.findSelf(session, ['/repo', '/repo/scripts'])).toBe(session.main)
  })

  it('normalizes refs', () => {
    expect(usage.normalizeRef('PR #12, #14')).toBe('#12,#14')
    expect(usage.normalizeRef('123')).toBe('#123')
    expect(usage.normalizeRef('none')).toBe('none')
    expect(usage.normalizeRef('weekly report')).toBe('weekly report')
  })
})

describe('ledger comments → studio status', () => {
  const now = Date.parse('2026-10-24T12:00:00Z')
  const since = now - 7 * 24 * 3600e3
  const comment = (o: object, id: number) => ({ id, created_at: '2026-10-24T11:00:00Z', body: usage.ledgerComment(o) })
  const entry = (role: string, ref: string, weighted: number, session: string, at = '2026-10-24T11:00:00Z') =>
    ({ v: 1, role, ref, at, session, weighted, turns: 1, subagents: 0, minutes: 1 })

  it('round-trips the marker, keeps a session once, splits shared refs and skips old runs', () => {
    const comments = [
      comment(entry('qa', '#12', 1_000_000, 'a'), 1),
      comment(entry('qa', '#12', 2_000_000, 'a'), 2), // same session posted again: latest wins
      comment(entry('builders', '#12,#14', 600_000, 'b'), 3),
      comment({ ...entry('fix', '#14', 100, 'c'), note: 'tricky --> note' }, 4),
      comment(entry('reporter', 'none', 50_000, 'd', '2026-10-01T00:00:00Z'), 5),
      { id: 6, created_at: '2026-10-24T11:00:00Z', body: 'a human comment' },
    ]
    const l = status.ledgerSummary(comments, since)

    expect(l.runs).toBe(3)
    expect(l.total).toBe(2_600_100)
    expect(l.roles.map((r: { role: string }) => r.role)).toEqual(['qa', 'builders', 'fix'])
    expect(l.refs).toEqual([{ ref: '#12', weighted: 2_300_000 }, { ref: '#14', weighted: 300_100 }])
  })

  it('keeps every ref, excludes runs at or after `until`, and renders only the top 5', () => {
    const comments = [1, 2, 3, 4, 5, 6].map((n) => comment(entry('builders', `#${n}`, n * 1000, `s${n}`), n))
    comments.push(comment(entry('qa', '#7', 9000, 's7', '2026-10-24T12:00:00Z'), 7))
    const l = status.ledgerSummary(comments, since, now)

    expect(l.runs).toBe(6)
    expect(l.refs.map((r: { ref: string }) => r.ref)).toEqual(['#6', '#5', '#4', '#3', '#2', '#1'])
    const md = status.render(
      { issues: [], prs: [], drafts: [], merged: [], building: [], ci: [], mainVerify: null, prodSmoke: null, steeringPaused: false, ledger: { number: 1, ...l } },
      now,
    )
    expect(md).toContain('Most expensive: #6 ~6k · #5 ~5k · #4 ~4k · #3 ~3k · #2 ~2k\n')
  })

  it('puts the ref in backticks in the human line', () => {
    expect(usage.ledgerComment(entry('qa', '#12', 1000, 'a')).split('\n')[0]).toContain('· `#12` ·')
  })
})

describe('ledger rollover (#1684)', () => {
  it('posts to the oldest open ledger with room, closes the full ones, opens one when none has room', () => {
    expect(usage.ledgerPostPlan([{ number: 151, comments: 2500 }])).toEqual({ post: null, close: [151] })
    expect(usage.ledgerPostPlan([{ number: 151, comments: 2399 }])).toEqual({ post: 151, close: [] })
    expect(usage.ledgerPostPlan([{ number: 151, comments: usage.LEDGER_ROLLOVER_AT }])).toEqual({ post: null, close: [151] })
    expect(usage.ledgerPostPlan([{ number: 1700, comments: 3 }, { number: 151, comments: 2500 }, { number: 1701, comments: 1 }]))
      .toEqual({ post: 1700, close: [151] })
    expect(usage.ledgerPostPlan([])).toEqual({ post: null, close: [] })
    expect(usage.LEDGER_ROLLOVER_AT).toBeLessThan(2500)
  })

  it('recognises GitHub refusing a comment at the cap, and nothing else', () => {
    const refused = new Error('Command failed: gh api -X POST repos/a/b/issues/151/comments --input -\n' +
      'gh: Commenting is disabled on issues with more than 2500 comments (HTTP 403)')
    expect(usage.isLedgerFullError(refused)).toBe(true)
    expect(usage.isLedgerFullError(new Error('gh: Not Found (HTTP 404)'))).toBe(false)
    expect(usage.isLedgerFullError(new Error('Command failed: gh api'))).toBe(false)
    expect(usage.isLedgerFullError(undefined)).toBe(false)
  })

  const DAY = 24 * 3600e3
  const now = Date.parse('2026-12-06T12:00:00Z')
  const issue = (number: number, created: string, closed: string | null) =>
    ({ number, state: closed ? 'closed' : 'open', created_at: created, closed_at: closed })
  const old = issue(12, '2026-01-01T00:00:00Z', '2026-06-01T00:00:00Z')
  const full = issue(151, '2026-06-01T00:00:00Z', '2026-12-06T08:00:00Z')
  const fresh = issue(1700, '2026-12-06T08:00:00Z', null)

  it('reads every ledger open during the window, oldest first', () => {
    expect(status.ledgerIssuesInWindow([fresh, full, old], now - DAY).map((i: { number: number }) => i.number)).toEqual([151, 1700])
    expect(status.ledgerIssuesInWindow([fresh, full, old], now - 7 * DAY).map((i: { number: number }) => i.number)).toEqual([151, 1700])
    // a window wholly before the rollover leaves the new one out, one wholly after it the old one
    expect(status.ledgerIssuesInWindow([fresh, full, old], now - 7 * DAY, now - 2 * DAY).map((i: { number: number }) => i.number)).toEqual([151])
    expect(status.ledgerIssuesInWindow([fresh, full, old], now - 2 * 3600e3).map((i: { number: number }) => i.number)).toEqual([1700])
    // a run that picked the full one just before it closed still counts
    expect(status.ledgerIssuesInWindow([fresh, full], Date.parse('2026-12-06T08:30:00Z')).map((i: { number: number }) => i.number)).toEqual([151, 1700])
  })

  it('sums the last 24 h across the closed ledger and the new one', async () => {
    const at = (h: number) => new Date(now - h * 3600e3).toISOString()
    const comment = (id: number, role: string, weighted: number, hoursAgo: number) => ({
      id, created_at: at(hoursAgo),
      body: usage.ledgerComment({ v: 1, role, ref: 'none', at: at(hoursAgo), session: `s${id}`, weighted, turns: 1, subagents: 0, minutes: 1 }),
    })
    const comments: Record<number, object[]> = {
      151: [comment(1, 'qa', 1000, 30), comment(2, 'builders', 2000, 6)],
      1700: [comment(3, 'fix', 400, 2)],
    }
    const calls: string[] = []
    const api = async (route: string, params: { issue_number?: number; state?: string; page?: number }) => {
      calls.push(`${route} ${params.issue_number ?? params.state}`)
      if (route.endsWith('/issues')) return [fresh, full, old]
      return params.page === 1 ? comments[params.issue_number as number] : []
    }
    const l = await status.collectLedger(api, now - DAY)
    expect(l.number).toBe(1700)
    expect(l.numbers).toEqual([151, 1700])
    expect(l.runs).toBe(2)
    expect(l.total).toBe(2400)
    expect(calls[0]).toBe('GET /repos/{owner}/{repo}/issues all')
  })
})
