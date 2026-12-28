#!/usr/bin/env node
// Token ledger: sums this Claude Code session's token use (its transcript plus every
// subagent transcript) and optionally appends one comment to the `token-ledger` issue.
// Every runbook ends with it (docs/agents/runbooks/README.md); studio-status.cjs and the
// Reporter read the comments back.
//
//   node scripts/run-usage.cjs --role qa --ref "#123" [--note "..."] [--json] [--post]
//   node scripts/run-usage.cjs --summary --since <ISO> [--until <ISO>]
//   node scripts/run-usage.cjs --self
//   node scripts/run-usage.cjs --turn-start
//
// --self prints the calling agent's own context, turns and weighted tokens so far, and
// what to do when it is past the builder budget (builder.md "Token budget"). A builder
// subagent's transcript is subagents/agent-<worktree>.jsonl, named after its worktree
// directory; any other cwd reads the session's own transcript (Fix runs directly).
//
// --turn-start prints when the calling agent's current turn began (epoch seconds), or
// nothing when it can't tell: quiet.sh counts its 270 s from there.
//
// --summary prints the ledger's runs logged in [since, until) as JSON (total, runs,
// per-role and per-ref weighted tokens, a session counted once), through the same
// ledgerSummary as the status page; the Reporter's token section reads it.
//
// Transcripts: ~/.claude/projects/<cwd-slug>/<session>.jsonl and
// ~/.claude/projects/<cwd-slug>/<session>/subagents/*.jsonl. The session is
// $CLAUDE_CODE_SESSION_ID, else the most recently modified top-level transcript.
// Streamed replies repeat one message on several lines with the same usage, so
// usage is counted once per message id + request id.
//
// "Weighted" = input + output + 1.25 × cache writes + 0.1 × cache reads: API pricing
// ratios, an approximation of plan usage, not its exact accounting.
//
// Each entry also carries `diag` (from diagnose()): where the context went. Peak context,
// compactions, cache misses (a turn that re-wrote most of its context instead of reading
// it from the cache) with their likely cause, and the heaviest tool results. It exists
// because cache writes were half of all spend in Oct 2026 and the totals alone can't say why.
//
// The ledger rolls over (#1684): GitHub refuses comments past 2500, so --post closes an open
// ledger at 2400 comments (or on that refusal) and opens the next, which names the one it
// continues. The readers (--summary, studio-status.cjs, studio-health.cjs) read every ledger
// issue open during their window (studio-status.cjs ledgerIssues).
//
// Never fails the session: any error prints a warning and exits 0.

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const LEDGER_LABEL = 'token-ledger'
const LEDGER_TITLE = '🧮 Token ledger'
const LEDGER_BODY = [
  'Token use per scheduled agent run. Each run appends one comment here with',
  '`node scripts/run-usage.cjs --role <role> --ref <what it worked on> --post`.',
  '',
  'The "weighted" figure is approximate: input + output + 1.25 × cache writes + 0.1 × cache',
  'reads (API pricing ratios, not the plan\'s exact accounting). The status page and the',
  'weekly report sum these comments.',
  '',
  'Agents only append comments. Not work: builders never claim it; nobody edits or closes it by hand.',
  'GitHub caps an issue at 2500 comments: run-usage.cjs closes this one at 2400 and opens the next,',
  'and the readers read the closed ones too for the window they ask about.',
].join('\n')

const weighted = (t) =>
  Math.round(t.input + t.output + 1.25 * t.cacheCreation + 0.1 * t.cacheRead)

const emptyTokens = () => ({ input: 0, cacheCreation: 0, cacheRead: 0, output: 0, turns: 0 })

/**
 * Pure: sums transcripts. `files` = [{ text, subagent }], each `text` a JSONL transcript.
 * Returns totals, per-model totals, turns, subagent count and wall minutes.
 */
function summarize(files) {
  const seen = new Map()
  let first = Infinity
  let last = -Infinity
  for (const { text } of files) {
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      let j
      try {
        j = JSON.parse(line)
      } catch {
        continue
      }
      const ts = j.timestamp ? Date.parse(j.timestamp) : NaN
      if (!Number.isNaN(ts)) {
        first = Math.min(first, ts)
        last = Math.max(last, ts)
      }
      const m = j.type === 'assistant' && j.message
      if (!m || !m.usage || m.model === '<synthetic>') continue
      const key = `${m.id || j.uuid}|${j.requestId || ''}`
      const prev = seen.get(key)
      // Repeated lines carry the same usage; keep the most complete one.
      if (!prev || (m.usage.output_tokens || 0) >= (prev.usage.output_tokens || 0)) {
        seen.set(key, { model: m.model || 'unknown', usage: m.usage })
      }
    }
  }
  const total = emptyTokens()
  const models = {}
  for (const { model, usage } of seen.values()) {
    const t = (models[model] ||= emptyTokens())
    for (const target of [t, total]) {
      target.input += usage.input_tokens || 0
      target.cacheCreation += usage.cache_creation_input_tokens || 0
      target.cacheRead += usage.cache_read_input_tokens || 0
      target.output += usage.output_tokens || 0
      target.turns += 1
    }
  }
  for (const t of Object.values(models)) t.weighted = weighted(t)
  return {
    ...total,
    weighted: weighted(total),
    models,
    subagents: files.filter((f) => f.subagent).length,
    minutes: first <= last ? Math.round((last - first) / 60e3) : 0,
  }
}

const MISS_MIN_TOKENS = 20_000
const IDLE_MINUTES = 5

/** What a command does before the part worth naming: `cd dir &&`, `S=/long/path;`, `SC_CHROME=… ` (#2893: every miss read "Bash: S=/tmp/…"). */
const COMMAND_PREAMBLE = /^(?:cd \S+ ?(?:&&|;) |(?:export )?\w+=(?:"[^"]*"|'[^']*'|\$\([^)]*\)|[^\s;"'$]|\$(?!\())*(?: ?(?:&&|;))? )+/

/** Pure: "Bash: npm run verify" from a tool_use block, short enough for a ledger line. */
function describeTool(block) {
  if (!block) return null
  const input = block.input || {}
  const arg = input.command || input.file_path || input.pattern || input.description || input.subagent_type || ''
  const short = String(arg).replace(/\s+/g, ' ').replace(COMMAND_PREAMBLE, '')
  return `${block.name}${short ? `: ${short}` : ''}`.slice(0, 90)
}

/** Pure: characters (and images) in a tool_result's content. */
function resultSize(content) {
  if (typeof content === 'string') return { chars: content.length, images: 0 }
  let chars = 0
  let images = 0
  for (const c of Array.isArray(content) ? content : []) {
    if (c && c.type === 'image') images += 1
    else if (c && typeof c.text === 'string') chars += c.text.length
  }
  return { chars, images }
}

/**
 * Pure: where a session's context went. `files` = [{ text, subagent }] as for summarize().
 * A cache miss is a turn that wrote ≥ 20k tokens to the cache and more than it read, i.e.
 * it paid again for context it had already seen. Its cause: "compaction" (first turn after
 * a compact boundary), "idle" (≥ 5 min since the agent's previous turn, so the cache
 * expired), "start" (an agent's first turn: expected, not counted as waste) or "other".
 * `agents` splits the run by transcript (0 = the main session, then each subagent): weighted
 * tokens, turns and peak context, so a multi-agent run shows which agent was heavy.
 */
function diagnose(files) {
  let peakContext = 0
  let compactions = 0
  let images = 0
  let resultChars = 0
  const misses = []
  const heavy = []
  const agents = []
  files.forEach(({ text }, agent) => {
    const seen = new Set()
    const own = { ...emptyTokens(), peakContext: 0 }
    const tools = new Map() // tool_use id → description
    let lastTs = NaN
    let lastTool = null
    let afterCompaction = false
    let first = true
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      let j
      try {
        j = JSON.parse(line)
      } catch {
        continue
      }
      if ((j.type === 'system' && j.subtype === 'compact_boundary') || j.isCompactSummary) {
        if (!afterCompaction) compactions += 1
        afterCompaction = true
        continue
      }
      if (j.type === 'user' && j.message && Array.isArray(j.message.content)) {
        for (const c of j.message.content) {
          if (!c || c.type !== 'tool_result') continue
          const size = resultSize(c.content)
          resultChars += size.chars
          images += size.images
          heavy.push({ agent, tool: tools.get(c.tool_use_id) || 'unknown', chars: size.chars, images: size.images })
        }
        continue
      }
      const m = j.type === 'assistant' && j.message
      if (!m || m.model === '<synthetic>') continue
      for (const c of Array.isArray(m.content) ? m.content : []) {
        if (c && c.type === 'tool_use') tools.set(c.id, describeTool(c))
      }
      const key = `${m.id || j.uuid}|${j.requestId || ''}`
      const ts = j.timestamp ? Date.parse(j.timestamp) : NaN
      if (m.usage && !seen.has(key)) {
        seen.add(key)
        const u = m.usage
        const write = u.cache_creation_input_tokens || 0
        const read = u.cache_read_input_tokens || 0
        const context = (u.input_tokens || 0) + write + read
        peakContext = Math.max(peakContext, context)
        own.input += u.input_tokens || 0
        own.cacheCreation += write
        own.cacheRead += read
        own.output += u.output_tokens || 0
        own.turns += 1
        own.peakContext = Math.max(own.peakContext, context)
        if (write >= MISS_MIN_TOKENS && write > read) {
          const gapMin = Number.isNaN(ts) || Number.isNaN(lastTs) ? null : Math.round((ts - lastTs) / 6e4)
          const cause = first ? 'start' : afterCompaction ? 'compaction' : gapMin !== null && gapMin >= IDLE_MINUTES ? 'idle' : 'other'
          misses.push({ agent, tokens: write, context, gapMin, cause, after: lastTool })
        }
        first = false
        afterCompaction = false
      }
      // A streamed message spreads its blocks over several lines: the last tool wins.
      for (const c of Array.isArray(m.content) ? m.content : []) {
        if (c && c.type === 'tool_use') lastTool = describeTool(c)
      }
      if (!Number.isNaN(ts)) lastTs = ts
    }
    agents.push({ agent, weighted: weighted(own), turns: own.turns, peakContext: own.peakContext })
  })
  const wasted = misses.filter((x) => x.cause !== 'start')
  const causes = {}
  for (const x of wasted) causes[x.cause] = (causes[x.cause] || 0) + 1
  return {
    peakContext,
    compactions,
    misses: wasted.length,
    missTokens: wasted.reduce((n, x) => n + x.tokens, 0),
    causes,
    topMisses: wasted.sort((a, b) => b.tokens - a.tokens).slice(0, 5),
    resultChars,
    images,
    heaviest: heavy.sort((a, b) => b.chars - a.chars).slice(0, 5),
    agents,
  }
}

/**
 * builder.md "Token budget": past `context` / `weighted` a run stops reading and ships what it has;
 * past `wrapContext` / `wrapWeighted` it starts no new exploration or tuning loop (#770: a builder
 * that read the first warning at 200k still went on to 348k).
 */
const SELF_LIMITS = { context: 200_000, weighted: 2_500_000, wrapContext: 150_000, wrapWeighted: 1_800_000 }

/** Pure: one agent's transcript so far → its last turn's context, turns, weighted tokens and verdict. */
function selfCheck(text, limits = SELF_LIMITS) {
  const s = summarize([{ text, subagent: false }])
  let context = 0
  for (const line of text.split('\n')) {
    if (!line.includes('"usage"')) continue
    try {
      const u = JSON.parse(line).message.usage
      context = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0)
    } catch {
      // not an assistant turn
    }
  }
  const over = []
  if (context > limits.context) over.push(`context over ${fmtTokens(limits.context)}`)
  if (s.weighted > limits.weighted) over.push(`over ${fmtTokens(limits.weighted)} weighted`)
  const near = []
  if (limits.wrapContext && context > limits.wrapContext) near.push(`context over ${fmtTokens(limits.wrapContext)}`)
  if (limits.wrapWeighted && s.weighted > limits.wrapWeighted) near.push(`over ${fmtTokens(limits.wrapWeighted)} weighted`)
  const { causes, misses, missTokens } = diagnose([{ text, subagent: false }])
  const idle = causes.idle
    ? ` · cache misses: ${misses} (${fmtTokens(missTokens)} tokens paid again), ${causes.idle} after 5+ min without a turn: keep each message under 270 s in all`
    : ''
  const head = `context ${fmtTokens(context)} · ${s.turns} turns · ~${fmtTokens(s.weighted)} weighted so far${idle}`
  const verdict = over.length
    ? `OVER BUDGET (${over.join(', ')}): stop now, commit and ship the slice that works as it stands, file the rest as a follow-up issue`
    : near.length
      ? `WRAP UP (${near.join(', ')}): finish the step in hand, then ship; no new reading or tuning rounds`
      : 'within budget'
  return { context, turns: s.turns, weighted: s.weighted, over: over.length > 0, wrapUp: near.length > 0, line: `${head} · ${verdict}` }
}

/** Pure: when the message whose Bash call is still running was sent, in ms; null when none is (a dispatcher waiting on its subagents, a backgrounded command). */
function turnStart(text) {
  let id = null
  let start = NaN
  const waiting = new Set()
  for (const line of text.split('\n')) {
    let j
    try {
      j = JSON.parse(line)
    } catch {
      continue // blank, or the line being written
    }
    const m = j && j.message
    if (!m || !Array.isArray(m.content)) continue
    if (j.type === 'assistant' && m.id !== id) {
      id = m.id
      start = Date.parse(j.timestamp)
      waiting.clear()
    }
    for (const c of m.content) {
      if (c.type === 'tool_use' && c.name === 'Bash') waiting.add(c.id)
      if (c.type === 'tool_result') waiting.delete(c.tool_use_id)
    }
  }
  return waiting.size && !Number.isNaN(start) ? start : null
}

/** The calling agent's own transcript: the worktree builder's subagent file (known by this script's path once it has `cd`ed out, #2893), else the session's. */
function findSelf(session = findSession(), from = [process.cwd(), __dirname]) {
  const dirs = from.flatMap((d) => d.split(path.sep))
  const own = session.subagents.find((f) => dirs.includes(path.basename(f, '.jsonl')))
  return own || session.main
}

function fmtTokens(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`
  return String(n)
}

/** Pure: the ledger comment (one human line + a machine-readable marker). */
function ledgerComment(entry) {
  // In backticks, so `#123` doesn't add a cross-reference to that PR's timeline every run.
  const ref = entry.ref === 'none' ? 'no ref' : `\`${entry.ref}\``
  const line = `🧮 **${entry.role}** · ${ref} · ~${fmtTokens(entry.weighted)} weighted tokens · ` +
    `${entry.turns} turns · ${entry.subagents} subagents · ${entry.minutes} min` +
    (entry.diag
      ? ` · peak ctx ${fmtTokens(entry.diag.peakContext)} · ${entry.diag.compactions} compactions · ` +
        `${entry.diag.misses} cache misses (~${fmtTokens(entry.diag.missTokens)})`
      : '') +
    (entry.note ? ` · ${entry.note}` : '')
  // Escape `-->` so a note can't end the HTML comment early (still valid JSON).
  return `${line}\n<!-- ledger ${JSON.stringify(entry).replace(/-->/g, '--\\u003e')} -->`
}

/** Pure: "123", "PR #123", "#12, #14" → "#123" / "#12,#14"; anything else unchanged. */
function normalizeRef(ref) {
  if (!ref || ref === 'none') return 'none'
  const s = String(ref)
  return /^(\s*(pr|issue)?\s*#?\d+\s*,?)+$/i.test(s) ? s.match(/\d+/g).map((n) => `#${n}`).join(',') : s
}

/**
 * GitHub refuses comments on an issue past 2500 (#1684). A ledger is closed at 2400, leaving
 * room for runs that picked it before another closed it.
 */
const LEDGER_ROLLOVER_AT = 2400

/**
 * Pure: where the next ledger line goes, from the open `token-ledger` issues (REST objects with
 * `number` and `comments`). Every open one at LEDGER_ROLLOVER_AT comments or more is closed;
 * the line goes to the oldest open one under it, or `post: null` when a new one must be opened.
 */
function ledgerPostPlan(open, rolloverAt = LEDGER_ROLLOVER_AT) {
  const sorted = [...open].sort((a, b) => a.number - b.number)
  const close = sorted.filter((i) => (i.comments || 0) >= rolloverAt).map((i) => i.number)
  const room = sorted.find((i) => (i.comments || 0) < rolloverAt)
  return { post: room ? room.number : null, close }
}

/** Pure: whether a failed post is GitHub's comment cap ("Commenting is disabled on issues with more than 2500 comments"). */
function isLedgerFullError(e) {
  return /commenting is disabled on issues with more than \d+ comments/i.test(String((e && e.message) || e))
}

// ---------- transcripts on disk ----------

function findSession(env = process.env) {
  const root = path.join(env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects')
  const dirs = fs.readdirSync(root).map((d) => path.join(root, d)).filter((d) => fs.statSync(d).isDirectory())
  let main = null
  if (env.CLAUDE_CODE_SESSION_ID) {
    main = dirs.map((d) => path.join(d, `${env.CLAUDE_CODE_SESSION_ID}.jsonl`)).find((f) => fs.existsSync(f)) || null
  }
  if (!main) {
    const all = dirs.flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(d, f)))
    main = all.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || null
  }
  if (!main) throw new Error(`no transcript under ${root}`)
  const subDir = path.join(main.replace(/\.jsonl$/, ''), 'subagents')
  const subagents = fs.existsSync(subDir)
    ? fs.readdirSync(subDir).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(subDir, f))
    : []
  return { id: path.basename(main, '.jsonl'), main, subagents }
}

// ---------- GitHub (REST through gh; GraphQL is blocked) ----------

function repoSlug() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim()
    const m = url.match(/([^/:]+)\/([^/]+?)(?:\.git)?$/)
    if (m) return `${m[1]}/${m[2]}`
  } catch {
    // fall through
  }
  return 'alexbelyeu/shootercoaster'
}

function gh(method, route, body) {
  const args = ['api', '-X', method, route]
  if (body) args.push('--input', '-')
  let out
  try {
    out = execFileSync('gh', args, { encoding: 'utf8', input: body ? JSON.stringify(body) : undefined, maxBuffer: 16e6, stdio: 'pipe' })
  } catch (e) {
    // gh prints the API's reason on stderr (and the error body on stdout): keep it on the error.
    e.message = [e.message, e.stderr, e.stdout].filter(Boolean).join('\n')
    throw e
  }
  return out.trim() ? JSON.parse(out) : null
}

function openLedger(repo, previous) {
  try {
    gh('POST', `repos/${repo}/labels`, { name: LEDGER_LABEL, color: 'c5def5', description: 'Token use per agent run (agents only append comments; not work)' })
  } catch {
    // label already exists
  }
  const body = previous ? `${LEDGER_BODY}\n\nContinues #${previous}.` : LEDGER_BODY
  return gh('POST', `repos/${repo}/issues`, { title: LEDGER_TITLE, body, labels: [LEDGER_LABEL] }).number
}

function closeLedger(repo, n) {
  gh('PATCH', `repos/${repo}/issues/${n}`, { state: 'closed', state_reason: 'completed' })
  console.log(`Closed full ledger ${repo}#${n}`)
}

/**
 * Appends `body` to the ledger, rolling it over when it is full (#1684): a ledger at
 * LEDGER_ROLLOVER_AT comments, or one GitHub refuses at its cap, is closed and the next opened.
 */
function postToLedger(repo, body) {
  const open = gh('GET', `repos/${repo}/issues?labels=${LEDGER_LABEL}&state=open&per_page=10`)
  const plan = ledgerPostPlan(open)
  for (const n of plan.close) closeLedger(repo, n)
  let n = plan.post ?? openLedger(repo, plan.close.at(-1))
  try {
    gh('POST', `repos/${repo}/issues/${n}/comments`, { body })
  } catch (e) {
    if (!isLedgerFullError(e)) throw e
    closeLedger(repo, n)
    n = openLedger(repo, n)
    gh('POST', `repos/${repo}/issues/${n}/comments`, { body })
  }
  return n
}

// ---------- CLI ----------

function parseArgs(argv) {
  const a = { role: 'unknown', ref: 'none', note: '', since: '', until: '', json: false, post: false, summary: false, self: false, turnStart: false }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--json') a.json = true
    else if (k === '--post') a.post = true
    else if (k === '--summary') a.summary = true
    else if (k === '--self') a.self = true
    else if (k === '--turn-start') a.turnStart = true
    else if (['--role', '--ref', '--note', '--since', '--until'].includes(k)) a[k.slice(2)] = argv[++i] || ''
  }
  return a
}

/** --summary: the ledger's runs in [since, until) as JSON, summed like the status page. */
async function printSummary(args) {
  const since = Date.parse(args.since)
  const until = args.until ? Date.parse(args.until) : Infinity
  if (Number.isNaN(since) || Number.isNaN(until)) throw new Error('--summary needs --since <ISO> (and optionally --until <ISO>)')
  const status = require('./studio-status.cjs')
  const ledger = await status.collectLedger(status.ghReadApi(repoSlug()), since, until)
  console.log(JSON.stringify(ledger || { number: null, numbers: [], total: 0, runs: 0, roles: [], refs: [] }, null, 2))
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.summary) return printSummary(args)
  if (args.turnStart) {
    const start = turnStart(fs.readFileSync(findSelf(), 'utf8'))
    if (start !== null) console.log(Math.floor(start / 1000))
    return
  }
  if (args.self) return console.log(selfCheck(fs.readFileSync(findSelf(), 'utf8')).line)
  const session = findSession()
  const files = [
    { text: fs.readFileSync(session.main, 'utf8'), subagent: false },
    ...session.subagents.map((f) => ({ text: fs.readFileSync(f, 'utf8'), subagent: true })),
  ]
  const s = summarize(files)
  const entry = {
    v: 1,
    role: args.role,
    ref: normalizeRef(args.ref),
    ...(args.note ? { note: args.note } : {}),
    at: new Date().toISOString(),
    session: session.id,
    weighted: s.weighted,
    input: s.input,
    output: s.output,
    cacheCreation: s.cacheCreation,
    cacheRead: s.cacheRead,
    turns: s.turns,
    subagents: s.subagents,
    minutes: s.minutes,
    models: s.models,
    diag: diagnose(files),
  }
  const comment = ledgerComment(entry)
  console.log(args.json ? JSON.stringify(entry, null, 2) : comment.split('\n')[0])
  if (args.post) {
    const repo = repoSlug()
    const n = postToLedger(repo, comment)
    console.log(`Posted to ${repo}#${n}`)
  }
}

module.exports = { summarize, diagnose, selfCheck, describeTool, turnStart, findSelf, weighted, ledgerComment, normalizeRef, fmtTokens, ledgerPostPlan, isLedgerFullError, LEDGER_ROLLOVER_AT }

if (require.main === module) {
  Promise.resolve()
    .then(main)
    .catch((e) => console.warn(`run-usage: warning, skipped (${e && e.message ? e.message.split('\n')[0] : e})`))
    .then(() => process.exit(0))
}
