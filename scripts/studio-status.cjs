// Live "Studio status" page for Alex: rewrites the body of one GitHub issue
// (label `studio-status`) with what the autonomous studio is doing right now.
//
// Run by .github/workflows/studio-status.yml (actions/github-script) on every issue / label
// change, issue comment, finished CI / prod-smoke / auto-merge run, and every 15 minutes.
// Read-only except for that one issue (and creating it + its label the first time).
//
// Local dry run (prints the markdown, writes nothing):
//   node scripts/studio-status.cjs --dry-run

const { fetchTelemetry, phoneFrameBudget, telemetrySection } = require('./playerTelemetry.cjs')
const { latestVerify } = require('./automerge.cjs')

const TZ = 'America/New_York'
const STATUS_LABEL = 'studio-status'
const STATUS_TITLE = '📊 Studio status (live)'
const SITE = 'https://scoaster.com'
const REPO = 'alexbelyeu/shooterCoaster'
const LEDGER_LABEL = 'token-ledger'
/** Alex's other pause switch (besides an open `pause` issue). */
const STEERING_PAUSE = /^pause:\s*true/m

// Keep in sync with the scheduled tasks (times are New York wall-clock) and with the control
// center's copy (alexbelyeu/studio-control src/lib/config.ts). Checked 2026-11-18.
// days: 0 = Sunday … 6 = Saturday; omitted = every day.
const SCHEDULE = [
  { who: 'Director', what: 'plans the week, files issues', times: ['10:58'], days: [1] },
  { who: 'Marketer', what: 'metrics, growth issues, drafts for you', times: ['14:32'], days: [1] },
  { who: 'Reporter', what: 'weekly report email', times: ['17:51'], days: [1] },
  { who: 'Builders', what: 'build the top issues, open PRs', times: ['10:27', '14:27', '18:27', '22:27'] },
  { who: 'QA', what: 'sweep: review PRs QA (on label) missed', times: ['16:47'] },
  { who: 'Maintainer', what: 'health, stale claims, tech debt', times: ['02:00'] },
]

const HOUR = 3600e3
const DAY = 24 * HOUR

// ---------- time helpers ----------

function zonedParts(ms) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', weekday: 'short',
  })
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday)
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, wd }
}

/** UTC ms for a New York wall-clock time. */
function zonedToUtc(y, m, d, h, mi) {
  const guess = Date.UTC(y, m - 1, d, h, mi)
  const p = zonedParts(guess)
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - guess
  return guess - offset
}

// ---------- pause ----------
// Alex pauses with an open `pause` issue (a `PAUSE until 2026-10-21 08:00` title, New York time,
// ends by itself) or `pause: true` in STEERING.md. scripts/pause-check.sh reads the same switches.

/** When a pause issue's `until <date>[ <time>]` (New York time) ends, or null for "until closed". */
function pauseUntil(title) {
  const m = /until\s+(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/i.exec(title || '')
  return m ? zonedToUtc(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0)) : null
}

const isLivePause = (issue, now) => {
  const until = pauseUntil(issue.title)
  return until === null || now < until
}

/** { paused, steering, issues: the live pause issues, endedAt: when the latest pause ended (ms) or null }. */
async function readPauseState(api, now) {
  let steering = false
  try {
    const f = await api('GET /repos/{owner}/{repo}/contents/{path}', { path: 'docs/agents/STEERING.md' })
    steering = STEERING_PAUSE.test(Buffer.from(f.content, 'base64').toString('utf8'))
  } catch {
    steering = false
  }
  const [open, closed] = await Promise.all([
    api('GET /repos/{owner}/{repo}/issues', { state: 'open', labels: 'pause', per_page: 20 }),
    api('GET /repos/{owner}/{repo}/issues', { state: 'closed', labels: 'pause', sort: 'updated', direction: 'desc', per_page: 10 }),
  ])
  const openIssues = open.filter((i) => !i.pull_request)
  const issues = openIssues.filter((i) => isLivePause(i, now))
  const ends = [
    ...closed.filter((i) => !i.pull_request && i.closed_at).map((i) => Date.parse(i.closed_at)),
    ...openIssues.map((i) => pauseUntil(i.title)).filter((u) => u !== null && u <= now),
  ]
  return { paused: steering || issues.length > 0, steering, issues, endedAt: ends.length ? Math.max(...ends) : null }
}

function fmtTime(ms, now) {
  const sameDay = zonedParts(ms).d === zonedParts(now).d && Math.abs(ms - now) < DAY
  const opts = { timeZone: TZ, hour: 'numeric', minute: '2-digit' }
  if (!sameDay) opts.weekday = 'short'
  return new Intl.DateTimeFormat('en-US', opts).format(new Date(ms))
}

function fmtDur(ms) {
  const m = Math.round(Math.abs(ms) / 60e3)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`
  const d = Math.floor(h / 24)
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`
}

const ago = (ms, now) => `${fmtDur(now - ms)} ago`

function nextRun(entry, now) {
  for (let offset = 0; offset <= 8; offset++) {
    const p = zonedParts(now + offset * DAY)
    if (entry.days && !entry.days.includes(p.wd)) continue
    for (const t of entry.times) {
      const [h, mi] = t.split(':').map(Number)
      const at = zonedToUtc(p.y, p.m, p.d, h, mi)
      if (at > now) return at
    }
  }
  return null
}

function usual(entry) {
  const t = entry.times
    .map((s) => {
      const [h, mi] = s.split(':').map(Number)
      return `${((h + 11) % 12) + 1}:${String(mi).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
    })
    .join(' · ')
  if (!entry.days) return `${t} daily`
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return `${entry.days.map((d) => names[d]).join(', ')} ${t}`
}

// ---------- markdown helpers ----------

/** A title as markdown text: its `[`, `]`, `|` and the like can't open a link, close one or split a table cell. */
const mdText = (s) => String(s).replace(/[\\`*_[\]<>|]/g, '\\$&')
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ')
const short = (s, n = 70) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const hasLabel = (x, name) => x.labels.some((l) => (typeof l === 'string' ? l : l.name) === name)
const prio = (x) => (hasLabel(x, 'P1') ? 1 : hasLabel(x, 'P2') ? 2 : hasLabel(x, 'P3') ? 3 : 4)

function table(head, rows) {
  if (!rows.length) return '_None._\n'
  return [
    `| ${head.join(' | ')} |`,
    `|${head.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
  ].join('\n') + '\n'
}

// ---------- token ledger ----------
// Comments appended by scripts/run-usage.cjs end with `<!-- ledger {json} -->`. Parsed
// here rather than required from that script: the workflow checks out only this file.

const fmtTokens = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(Math.round(n)))

/**
 * Pure: weighted tokens per role and per ref (most expensive first), from the ledger
 * comments of runs logged in [since, until) (ms). Also used by `run-usage.cjs --summary`.
 */
function ledgerSummary(comments, since, until = Infinity) {
  const bySession = new Map()
  for (const c of comments) {
    const m = /<!-- ledger (\{.*\}) -->/.exec(c.body || '')
    if (!m) continue
    let e
    try {
      e = JSON.parse(m[1])
    } catch {
      continue
    }
    const at = Date.parse(e.at || c.created_at)
    if (!(at >= since && at < until) || !(e.weighted > 0)) continue
    bySession.set(e.session || c.id, e) // a session that posted twice counts once (its latest)
  }
  const roles = {}
  const refs = {}
  let total = 0
  for (const e of bySession.values()) {
    total += e.weighted
    const r = (roles[e.role] ||= { runs: 0, weighted: 0 })
    r.runs += 1
    r.weighted += e.weighted
    const nums = String(e.ref || '').match(/#\d+/g) || []
    for (const n of nums) refs[n] = (refs[n] || 0) + e.weighted / nums.length // shared runs split evenly
  }
  return {
    total,
    runs: bySession.size,
    roles: Object.entries(roles).map(([role, r]) => ({ role, ...r })).sort((a, b) => b.weighted - a.weighted),
    refs: Object.entries(refs).map(([ref, weighted]) => ({ ref, weighted })).sort((a, b) => b.weighted - a.weighted),
  }
}

/**
 * Pure: the ledger issues that can hold runs logged in [since, until) (ms), oldest first.
 * run-usage.cjs closes a full ledger and opens the next (#1684), so a window can span
 * several: every open one, and each closed one still open at `since` (with an hour's grace
 * for a run that picked it just before it closed) that was opened before `until`.
 */
function ledgerIssuesInWindow(issues, since, until = Infinity) {
  return issues
    .filter((i) => i.state === 'open' || !i.closed_at || Date.parse(i.closed_at) + 3600e3 >= since)
    .filter((i) => !i.created_at || Date.parse(i.created_at) < until)
    .sort((a, b) => a.number - b.number)
}

/** The ledger issues for [since, until): the ten newest `token-ledger` issues, open or closed, filtered. */
async function ledgerIssues(api, since, until = Infinity) {
  const recent = await api('GET /repos/{owner}/{repo}/issues', {
    state: 'all', labels: LEDGER_LABEL, sort: 'created', direction: 'desc', per_page: 10,
  })
  return ledgerIssuesInWindow(recent, since, until)
}

/**
 * The ledger's summary for runs logged in [since, until) (ms), read from every ledger issue
 * in the window, or null when there is none. `number` is the newest (where runs post now).
 * Its own label query, since the ledger can fall outside the first 100 open issues; pages
 * through the comments.
 */
async function collectLedger(api, since, until = Infinity) {
  const issues = await ledgerIssues(api, since, until)
  if (!issues.length) return null
  const comments = []
  for (const issue of issues) {
    for (let page = 1; page <= 30; page++) {
      const batch = await api('GET /repos/{owner}/{repo}/issues/{issue_number}/comments', {
        issue_number: issue.number, since: new Date(since).toISOString(), per_page: 100, page,
      })
      comments.push(...batch)
      if (batch.length < 100) break
    }
  }
  return { number: issues[issues.length - 1].number, numbers: issues.map((i) => i.number), ...ledgerSummary(comments, since, until) }
}

// ---------- milestones ----------
// The Director's roadmap milestones (PROTOCOL.md "Source of truth"). GitHub stores a
// due date as midnight UTC, so it is shown in UTC.

const fmtDue = (ms) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(ms))

/**
 * Pure: the Milestones section, or '' when no milestone is open, soonest due first (no due
 * date last). Each milestone is the REST shape (`number`, `title`, `html_url`, `due_on`,
 * `open_issues`, `closed_issues`) plus `p1`, its open P1 issues (null when that lookup failed:
 * the bar still shows).
 */
function milestoneSection(milestones, now) {
  if (!milestones || !milestones.length) return ''
  const dueAt = (m) => (m.due_on ? Date.parse(m.due_on) : Infinity)
  const lines = [...milestones].sort((a, b) => dueAt(a) - dueAt(b) || a.number - b.number).map((m) => {
    const total = m.open_issues + m.closed_issues
    const frac = total ? m.closed_issues / total : 0
    const filled = Math.floor(frac * 10)
    const bar = '█'.repeat(filled) + '░'.repeat(10 - filled)
    let due = 'no due date'
    if (m.due_on) {
      const at = Date.parse(m.due_on)
      const days = Math.ceil((at - now) / DAY)
      const left = days > 0 ? `${days} day${days === 1 ? '' : 's'} left` : days === 0 ? 'due today' : `⚠️ ${-days} day${days === -1 ? '' : 's'} overdue`
      due = `due ${fmtDue(at)} (${left})`
    }
    const p1 = !m.p1
      ? 'Open P1s unavailable.'
      : m.p1.length
        ? `Open P1: ${m.p1.map((i) => `#${i.number} ${mdText(short(i.title, 50))}`).join(' · ')}`
        : 'No open P1.'
    return `**[${mdText(m.title)}](${m.html_url})** · ${due}\n\`${bar}\` ${m.closed_issues} / ${total} closed (${Math.floor(frac * 100)} %) · ${p1}`
  })
  return `### 🎯 Milestones\n${lines.join('\n\n')}\n`
}

/** Open milestones, each with its open P1 issues (null when that request fails). */
async function collectMilestones(api) {
  const open = await api('GET /repos/{owner}/{repo}/milestones', { state: 'open', per_page: 30 })
  return Promise.all(open.map(async (m) => {
    const p1 = await api('GET /repos/{owner}/{repo}/issues', { state: 'open', milestone: m.number, labels: 'P1', per_page: 100 }).catch(() => null)
    return { ...m, p1: p1 && p1.filter((i) => !i.pull_request).sort((a, b) => a.number - b.number) }
  }))
}

// ---------- production suites ----------
// prod-smoke.yml runs two suites (#359): the deploy check after every production deploy and the nightly full smoke.
// A run's event names its suite; a manual dispatch's `suite` input isn't in the run's REST shape, so its jobs do.

const meaningful = (run) => run.status === 'completed' && !['skipped', 'cancelled'].includes(run.conclusion)

/** Pure: 'deploy', 'nightly' or null for one prod-smoke.yml run; `jobs` (its jobs) only matters for a dispatch. */
function prodSuite(run, jobs = []) {
  if (run.event === 'deployment_status') return 'deploy'
  if (run.event === 'schedule') return 'nightly'
  if (run.event !== 'workflow_dispatch') return null
  const ran = jobs.filter((j) => j.conclusion !== 'skipped')
  if (ran.some((j) => j.name === 'deploy')) return 'deploy'
  if (ran.some((j) => j.name.startsWith('nightly'))) return 'nightly'
  return null
}

/**
 * Pure: the newest run that checked something of each suite, `{ deploy, nightly }` (null for none). Skipped runs
 * (a non-production deploy) and cancelled ones (superseded by a newer deploy) checked nothing. `jobsOf(run)` gives a
 * dispatch's jobs.
 */
function pickProdRuns(runs, jobsOf = () => []) {
  const picked = { deploy: null, nightly: null }
  for (const run of [...runs].filter(meaningful).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    const suite = prodSuite(run, jobsOf(run))
    if (suite && !picked[suite]) picked[suite] = run
  }
  return picked
}

async function collectProdSmoke(api) {
  // The nightly runs once a day among many deploys: ask for each event's runs on its own.
  const runsOf = async (event) =>
    (await api('GET /repos/{owner}/{repo}/actions/workflows/{workflow}/runs', { workflow: 'prod-smoke.yml', event, per_page: 20 })).workflow_runs
  const [deploys, nightlies, dispatches] = await Promise.all(['deployment_status', 'schedule', 'workflow_dispatch'].map(runsOf))
  const recent = dispatches.filter(meaningful).slice(0, 5)
  const jobs = new Map(await Promise.all(recent.map(async (run) =>
    [run.id, (await api('GET /repos/{owner}/{repo}/actions/runs/{run_id}/jobs', { run_id: run.id, per_page: 30 })).jobs])))
  return pickProdRuns([...deploys, ...nightlies, ...recent], (run) => jobs.get(run.id) || [])
}

// ---------- data ----------

async function collect(api, now) {
  const [openIssuesAndPrs, openPrs, closedPrs, branches] = await Promise.all([
    api('GET /repos/{owner}/{repo}/issues', { state: 'open', per_page: 100 }),
    api('GET /repos/{owner}/{repo}/pulls', { state: 'open', per_page: 100 }),
    api('GET /repos/{owner}/{repo}/pulls', { state: 'closed', sort: 'updated', direction: 'desc', per_page: 40 }),
    api('GET /repos/{owner}/{repo}/branches', { per_page: 100 }),
  ])
  const issues = openIssuesAndPrs.filter((i) => !i.pull_request)
  const prs = openPrs.filter((p) => !p.draft)
  const drafts = openPrs.filter((p) => p.draft)
  const merged = closedPrs
    .filter((p) => p.merged_at && now - Date.parse(p.merged_at) < 48 * HOUR)
    .sort((a, b) => Date.parse(b.merged_at) - Date.parse(a.merged_at))

  // Being built: claim time from the latest "Claimed by" comment, activity from the branch.
  const building = await Promise.all(
    issues.filter((i) => hasLabel(i, 'agent:in-progress')).map(async (i) => {
      const comments = await api('GET /repos/{owner}/{repo}/issues/{issue_number}/comments', {
        issue_number: i.number, per_page: 100,
      })
      const claim = [...comments].reverse().find((c) => /^Claimed by/i.test(c.body || ''))
      const claimedAt = Date.parse(claim ? claim.created_at : i.updated_at)
      const branch = branches.find((b) => b.name.startsWith(`agent/${i.number}-`))
      let pushedAt = null
      if (branch) {
        const c = await api('GET /repos/{owner}/{repo}/commits/{ref}', { ref: branch.name })
        pushedAt = Date.parse(c.commit.committer.date)
      }
      const pr = openPrs.find((p) => branch && p.head.ref === branch.name)
      return { issue: i, claimedAt, branch: branch && branch.name, pushedAt, pr }
    }),
  )

  const verifyRun = async (ref) =>
    latestVerify((await api('GET /repos/{owner}/{repo}/commits/{ref}/check-runs', { ref, per_page: 100 })).check_runs) || null

  // CI state for PRs that are in review or sent back.
  const verifyOf = async (sha) => {
    const run = await verifyRun(sha)
    if (!run) return '⏳ not started'
    if (run.status !== 'completed') return '⏳ running'
    return run.conclusion === 'success' ? '✅ green' : `❌ ${run.conclusion}`
  }
  const reviewPrs = prs.filter((p) => hasLabel(p, 'agent:needs-qa') || hasLabel(p, 'agent:qa-approved') || hasLabel(p, 'agent:changes-requested'))
  const ci = Object.fromEntries(await Promise.all(reviewPrs.map(async (p) => [p.number, await verifyOf(p.head.sha)])))

  // verify on main's head: automerge.yml dispatches CI there after every merge.
  let mainVerify = null
  try {
    mainVerify = await verifyRun('main')
  } catch {
    mainVerify = null
  }

  let prodSmoke = null
  try {
    prodSmoke = await collectProdSmoke(api)
  } catch {
    prodSmoke = null
  }

  const { steering: steeringPaused } = await readPauseState(api, now).catch(() => ({ steering: false }))

  const ledger = await collectLedger(api, now - 7 * DAY).catch(() => null)
  const milestones = await collectMilestones(api).catch(() => [])
  const telemetry = await fetchTelemetry()

  return { issues, prs, drafts, merged, building, ci, mainVerify, prodSmoke, steeringPaused, ledger, milestones, telemetry, phoneBudget: phoneFrameBudget() }
}

// ---------- render ----------

function render(data, now) {
  const { issues, prs, drafts, merged, building, ci, mainVerify, prodSmoke, steeringPaused, ledger, milestones, telemetry, phoneBudget } = data
  const pauses = issues.filter((i) => hasLabel(i, 'pause') && isLivePause(i, now))
  const inQa = prs.filter((p) => hasLabel(p, 'agent:needs-qa'))
    .sort((a, b) => prio(a) - prio(b) || Date.parse(a.created_at) - Date.parse(b.created_at))
  const approved = prs.filter((p) => hasLabel(p, 'agent:qa-approved'))
  const sentBack = prs.filter((p) => hasLabel(p, 'agent:changes-requested'))
  const blocked = issues.filter((i) => hasLabel(i, 'agent:blocked'))
  const prodBroken = issues.filter((i) => hasLabel(i, 'agent:prod-broken'))
  // prod-alert.cjs marks each suite's issue `<!-- prod-smoke:<suite> -->`.
  const brokenRef = (i) => {
    const suite = /<!-- prod-smoke:(\w+) -->/.exec(i.body || '')
    return suite ? `#${i.number} ${suite[1]}` : `#${i.number}`
  }
  const ready = issues.filter((i) => hasLabel(i, 'agent:ready') && !hasLabel(i, 'epic'))
    .sort((a, b) => prio(a) - prio(b) || a.number - b.number)
  const steering = issues.filter((i) => hasLabel(i, 'steering'))

  const runs = SCHEDULE.map((s) => ({ ...s, next: nextRun(s, now) })).sort((a, b) => a.next - b.next)
  const next = runs[0]
  const nextOf = (who) => runs.find((r) => r.who === who)
  const when = (r) => `${fmtTime(r.next, now)} (in ${fmtDur(r.next - now)})`

  const headline = []
  if (prodBroken.length) headline.push(`🚨 production smoke failing (${prodBroken.map(brokenRef).join(', ')})`)
  headline.push(building.length ? `🔨 ${building.length} being built` : '🔨 nothing being built')
  headline.push(`🔍 ${inQa.length} waiting for QA`)
  if (approved.length) headline.push(`✅ ${approved.length} approved, merging`)
  if (sentBack.length) headline.push(`↩️ ${sentBack.length} sent back`)
  if (blocked.length) headline.push(`⛔ ${blocked.length} blocked`)
  headline.push(`🚀 ${merged.length} shipped in 48h`)

  const out = []
  out.push('<!-- generated by scripts/studio-status.cjs; edits are overwritten -->')
  if (pauses.length || steeringPaused) {
    const why = pauses.length
      ? pauses.map((i) => `#${i.number} "${i.title}"`).join(', ') + ' — close it to resume'
      : '`pause: true` in docs/agents/STEERING.md'
    out.push(`> ⏸ **PAUSED** by ${why}. Agents start no new work and stop at their next checkpoint; approved PRs still auto-merge.`)
    out.push('')
  }
  out.push(`**${headline.join(' · ')}**`)
  out.push('')
  out.push(`**Next:** ${next.who} at ${when(next)} — ${next.what}.`)
  out.push('')
  out.push(`<sub>Updated ${fmtTime(now, now)} ET. Refreshes on every agent action and every 15 min. Work only moves when a scheduled run fires, so quiet gaps between runs are normal.</sub>`)
  out.push('')
  const roadmap = milestoneSection(milestones, now)
  if (roadmap) out.push(roadmap)

  out.push('### 🔨 Being built now')
  out.push(table(['Issue', 'Claimed', 'Last push', 'Status'], building
    .sort((a, b) => a.claimedAt - b.claimedAt)
    .map((b) => {
      const quietFor = now - (b.pushedAt || b.claimedAt)
      let note = 'working'
      if (b.pr) note = `PR #${b.pr.number} open`
      else if (now - b.claimedAt > 20 * HOUR) note = '⚠️ stale — Maintainer will release it'
      else if (quietFor > 2 * HOUR) note = `💤 quiet ${fmtDur(quietFor)}`
      return [`#${b.issue.number} ${short(b.issue.title)}`, ago(b.claimedAt, now), b.pushedAt ? ago(b.pushedAt, now) : 'no commits yet', note]
    })))

  out.push(`### 🔍 Waiting for QA — next QA run ${when(nextOf('QA'))}`)
  out.push(table(['PR', 'Opened', 'CI'], inQa.map((p) => [
    `#${p.number} ${prio(p) === 1 ? '**P1** ' : ''}${short(p.title)}`, ago(Date.parse(p.created_at), now), ci[p.number] || '—',
  ])))

  if (approved.length) {
    out.push('### ✅ Approved — merged once CI is green (checked after every CI run)')
    out.push(table(['PR', 'CI'], approved.map((p) => [`#${p.number} ${short(p.title)}`, ci[p.number] || '—'])))
  }

  out.push(`### ↩️ Sent back to builders — next builder run ${when(nextOf('Builders'))}`)
  out.push(table(['PR', 'Updated', 'CI'], sentBack.map((p) => [
    `#${p.number} ${short(p.title)}`, ago(Date.parse(p.updated_at), now), ci[p.number] || '—',
  ])))

  out.push('### ⛔ Blocked (needs the Director or you)')
  out.push(table(['Issue', 'Since'], blocked.map((i) => [`#${i.number} ${short(i.title)}`, ago(Date.parse(i.updated_at), now)])))

  out.push(`### 🚀 Shipped in the last 48h — live at ${SITE}`)
  out.push(merged.length
    ? merged.map((p) => `- ${fmtTime(Date.parse(p.merged_at), now)} — #${p.number} ${p.title}`).join('\n') + '\n'
    : '_Nothing merged in the last 48h._\n')

  out.push('### 🩺 Production')
  const suiteLine = (run) => !run
    ? 'no run yet'
    : `${run.conclusion === 'success' ? '✅ passed' : `❌ ${run.conclusion}`} ${ago(Date.parse(run.updated_at), now)} ([run](${run.html_url}))`
  const mainCi = !mainVerify
    ? 'no run on the latest commit'
    : mainVerify.status !== 'completed'
      ? `⏳ running (${mainVerify.head_sha.slice(0, 7)})`
      : `${mainVerify.conclusion === 'success' ? '✅ green' : `❌ ${mainVerify.conclusion}`} on ${mainVerify.head_sha.slice(0, 7)} ${ago(Date.parse(mainVerify.completed_at), now)} ([run](${mainVerify.html_url}))`
  out.push(
    `- \`main\` verify: ${mainCi}`,
    `- Deploy check: ${prodSmoke ? suiteLine(prodSmoke.deploy) : 'unavailable'}`,
    `- Nightly full smoke: ${prodSmoke ? suiteLine(prodSmoke.nightly) : 'unavailable'}`,
    `- Open prod-broken issues: ${prodBroken.length ? prodBroken.map(brokenRef).join(', ') : 'none'}`,
  )
  out.push('')

  // null: /api/telemetry didn't answer (the section says so); undefined: not collected (tests).
  if (telemetry !== undefined) out.push(...telemetrySection(telemetry, phoneBudget))

  if (ledger) {
    out.push('### 🧮 Token use (last 7 days)')
    if (!ledger.runs) out.push(`_No runs logged yet in #${ledger.number}._\n`)
    else {
      out.push(`~${fmtTokens(ledger.total)} weighted tokens over ${ledger.runs} runs (approximate; per-run log in #${ledger.number}).`)
      out.push('')
      out.push(table(['Role', 'Runs', 'Weighted'], ledger.roles.map((r) => [r.role, r.runs, fmtTokens(r.weighted)])))
      if (ledger.refs.length) out.push(`Most expensive: ${ledger.refs.slice(0, 5).map((t) => `${t.ref} ~${fmtTokens(t.weighted)}`).join(' · ')}\n`)
    }
  }

  out.push('### ⏰ Schedule (New York time)')
  out.push(table(['Who', 'Next run', 'Usual', 'Does'], runs.map((r) => [r.who, when(r), usual(r), r.what])))

  out.push('### 📋 Queue')
  const byP = [1, 2, 3].map((n) => `P${n}: ${ready.filter((i) => prio(i) === n).length}`).join(', ')
  out.push(`${ready.length} issues ready to build (${byP}). Up next:`)
  out.push(ready.slice(0, 5).map((i) => `- #${i.number} ${i.title}`).join('\n') || '- _(empty — builders will draw from the VISION.md backlog)_')
  if (drafts.length) out.push(`\nDraft PRs (unfinished work): ${drafts.map((p) => `#${p.number}`).join(', ')}`)
  if (steering.length) out.push(`\nOpen steering issues: ${steering.map((i) => `#${i.number}`).join(', ')}`)
  const forAlex = issues.filter((i) => hasLabel(i, 'needs-alex'))
  if (forAlex.length) out.push(`\n📣 Waiting on you (marketing): ${forAlex.map((i) => `#${i.number} ${short(i.title, 50)}`).join(' · ')}`)
  out.push('')
  out.push(`<sub>⏸ [Pause everything](https://github.com/${REPO}/issues/new?title=PAUSE&labels=pause&body=Close%20this%20issue%20to%20resume.) (or title it \`PAUSE until 2026-10-21 08:00\` to resume by itself) · Steer: edit \`docs/agents/STEERING.md\` or open an issue labelled \`steering\`.</sub>`)
  return out.join('\n')
}

// ---------- entry points ----------

async function upsertIssue(api, body) {
  const existing = await api('GET /repos/{owner}/{repo}/issues', { state: 'open', labels: STATUS_LABEL, per_page: 10 })
  if (existing.length) {
    const issue = existing.sort((a, b) => a.number - b.number)[0]
    if (issue.body === body) return { number: issue.number, changed: false }
    await api('PATCH /repos/{owner}/{repo}/issues/{issue_number}', { issue_number: issue.number, body, title: STATUS_TITLE })
    return { number: issue.number, changed: true }
  }
  try {
    await api('POST /repos/{owner}/{repo}/labels', {
      name: STATUS_LABEL, color: '0e8a16', description: 'The live studio status page (kept up to date by a workflow)',
    })
  } catch {
    // label already exists
  }
  const created = await api('POST /repos/{owner}/{repo}/issues', { title: STATUS_TITLE, body, labels: [STATUS_LABEL] })
  return { number: created.number, changed: true }
}

/** Called from actions/github-script. */
module.exports = async function run({ github, context, core }) {
  const api = async (route, params = {}) =>
    (await github.request(route, { owner: context.repo.owner, repo: context.repo.repo, ...params })).data
  const now = Date.now()
  const body = render(await collect(api, now), now)
  const res = await upsertIssue(api, body)
  core.info(`Studio status issue #${res.number} ${res.changed ? 'updated' : 'unchanged'}`)
}

/** A read-only `api` like the workflow's, through the `gh` CLI (local runs). */
function ghReadApi(repo = process.env.GITHUB_REPOSITORY || REPO) {
  const { execFileSync } = require('node:child_process')
  const [owner, name] = repo.split('/')
  return async (route, params = {}) => {
    const [method, tmpl] = route.split(' ')
    if (method !== 'GET') throw new Error('gh api adapter is read-only')
    const all = { owner, repo: name, ...params }
    const used = new Set()
    const path = tmpl.replace(/\{(\w+)\}/g, (_, k) => (used.add(k), encodeURIComponent(all[k])))
    const qs = Object.entries(all).filter(([k]) => !used.has(k)).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
    return JSON.parse(execFileSync('gh', ['api', qs ? `${path}?${qs}` : path], { encoding: 'utf8', maxBuffer: 64e6 }))
  }
}

module.exports.render = render
module.exports.ledgerSummary = ledgerSummary
module.exports.collectLedger = collectLedger
module.exports.ledgerIssues = ledgerIssues
module.exports.ledgerIssuesInWindow = ledgerIssuesInWindow
module.exports.collectMilestones = collectMilestones
module.exports.prodSuite = prodSuite
module.exports.pickProdRuns = pickProdRuns
module.exports.collectProdSmoke = collectProdSmoke
module.exports.milestoneSection = milestoneSection
module.exports.ghReadApi = ghReadApi
module.exports.nextRun = nextRun
module.exports.SCHEDULE = SCHEDULE
module.exports.readPauseState = readPauseState
module.exports.pauseUntil = pauseUntil

// Local dry run through the `gh` CLI: node scripts/studio-status.cjs --dry-run
if (require.main === module) {
  const api = ghReadApi()
  const now = Date.now()
  collect(api, now).then((d) => console.log(render(d, now))).catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
