#!/usr/bin/env node
/**
 * Bundle-size guardrail. Run after `npm run build`.
 * Fails if a world's chunk, the shared JS (every other chunk a player can download; `bundleBudgets.mjs`, #1509), total
 * gzipped JS in dist/ (the backstop), the largest chunk, or the startup JS (what index.html loads before the title, #376)
 * exceeds its budget in budgets.json, or the stylesheet index.html links does (#3102: it blocks the first paint; the other screens' sheets load with their chunks).
 * The test hook's chunk (`e2eHook-*.js`, loaded only under `?e2e=1`, #1113) is listed and held to the largest-chunk budget but
 * left out of the total, which measures what a player can download (#1114); it fails if index.html ever loads it. So is every
 * chunk only the hook imports (`audioRender`, the offline render `npm run audio:render` drives, #1316), and so are the
 * theme options waiting on Alex's pick (`theme-<slot>.<name>-*.js`, fetched only under `?theme=`, #1229).
 * In CI it also records what it measured for the merge gate (`bundleGate.cjs`, #3023).
 * The `?perf=1` recorder's chunk is left out the same way; it fails if index.html or a player's chunk loads it without the query, or the recorder is in any other chunk (#3214).
 * Raising a budget is a Director decision and must be logged in docs/agents/DECISIONS.md.
 * Also fails if the online leaderboard's server side (api/: Supabase's REST API and its key) reaches the browser,
 * or if one of Alex's notes in the gym blockout does (vite.config.ts strips them, #544), or the blockout is in the startup JS (#589).
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { checkChunkBudgets, RECORDER_CHUNK, recorderFailures } from './bundleBudgets.mjs'
import bundleGate from './bundleGate.cjs'

const budgets = JSON.parse(fs.readFileSync('budgets.json', 'utf8'))
const dir = 'dist/assets'
if (!fs.existsSync(dir)) {
  console.error('dist/assets not found — run `npm run build` first')
  process.exit(1)
}

// What index.html loads before the title: its entry script and modulepreloads. The rest (the level scene, the score engine…) is lazy.
const html = fs.readFileSync('dist/index.html', 'utf8')
const startup = new Set([...html.matchAll(/(?:src|href)="[^"]*\/assets\/([^"]+\.js)"/g)].map((m) => m[1]))

/** Only api/ may know these: the browser talks to /api/leaderboard and /api/telemetry and nothing else (#365, #373). */
const SERVER_ONLY = /SUPABASE_SECRET_KEY|SUPABASE_URL|\/rest\/v1\/|supabase\.co/
const leaks = []

/** The start of each blockout note, as plain words that read the same in any string escaping. */
const blockout = JSON.parse(fs.readFileSync('src/levels/environments/biomes/gym/blockout.json', 'utf8'))
const notes = [blockout.notes, ...blockout.items.map((item) => item.note)]
  .map((note) => note?.match(/^[\w ,.()-]{12,}/)?.[0])
  .filter(Boolean)
const noteLeaks = []
/** The blockout's piece ids, but the climbed walls' (`gymLevel.ts` names those): the title never loads the blockout (#589). */
const pieceIds = blockout.items.map((item) => item.id).filter((id) => id.includes('-') && !id.startsWith('w-'))
const blockoutAtStartup = []

/** `window.__SC_TEST__`, which only `?e2e=1` imports (#1113): the total leaves it and what only it imports out (#1114, #1316). Renamed, it counts again. */
const E2E_HOOK = /^e2eHook-[\w-]+\.js$/
/** A `?theme=` option's score (`audio/scores/index.ts`, chunk name from vite.config.ts): never fetched without the query (#1229). */
const THEME_OPTION = /^theme-[\w-]+\.[\w-]+-[\w-]+\.js$/

/** `hitchLog.ts`'s report line, which only the `?perf=1` recorder's chunk may hold: one shared import once put it in a chunk every level loads (#3214). */
const RECORDER_TEXT = 'programs after warm-up'
const recorderIn = []

const chunkFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.js'))
/**
 * The chunks `roots` name, transitively (static imports, dynamic imports and their preload lists), walking through the test
 * hook only when it is a root. From index.html that is what a player's page can fetch: a chunk only the hook names is e2e-only too.
 */
function reachableFrom(roots) {
  const files = new Set(chunkFiles)
  const seen = new Set()
  const queue = [...roots]
  while (queue.length) {
    const f = queue.pop()
    if (seen.has(f) || !files.has(f) || (E2E_HOOK.test(f) && !roots.includes(f))) continue
    seen.add(f)
    const text = fs.readFileSync(path.join(dir, f), 'utf8')
    for (const m of text.matchAll(/[\w.-]+-[\w-]{8}\.js/g)) if (files.has(m[0])) queue.push(m[0])
  }
  return seen
}
const startupCss = [...html.matchAll(/href="[^"]*\/assets\/([^"]+\.css)"/g)].map((m) => m[1])
const startupCssGz = startupCss.reduce((sum, f) => sum + zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length, 0)
const reachable = reachableFrom([...startup])
/** Neither index.html nor the hook names it: the walk missed an import, and the total would miss its bytes. */
const hookReachable = reachableFrom(chunkFiles.filter((f) => E2E_HOOK.test(f)))
const orphans = chunkFiles.filter((f) => !reachable.has(f) && !hookReachable.has(f))

let totalGz = 0
let largestGz = 0
let startupGz = 0
const rows = []
/** What a player can download, for the per-world and shared budgets and the recorder's import check. */
const counted = []
for (const f of chunkFiles) {
  const buf = fs.readFileSync(path.join(dir, f))
  const gz = zlib.gzipSync(buf, { level: 9 }).length
  const e2eOnly = !reachable.has(f)
  const themeOnly = THEME_OPTION.test(f)
  const perfOnly = RECORDER_CHUNK.test(f)
  const text = buf.toString('utf8')
  if (!e2eOnly && !themeOnly && !perfOnly) {
    totalGz += gz
    counted.push({ file: f, gz, text })
  }
  largestGz = Math.max(largestGz, gz)
  if (startup.has(f)) startupGz += gz
  if (SERVER_ONLY.test(text)) leaks.push(f)
  if (text.includes(RECORDER_TEXT)) recorderIn.push(f)
  if (notes.some((note) => text.includes(note))) noteLeaks.push(f)
  if (startup.has(f) && pieceIds.some((id) => text.includes(id))) blockoutAtStartup.push(f)
  const tag = startup.has(f) ? '  (startup)' : e2eOnly ? '  (e2e only, not in total)' : themeOnly ? '  (?theme= only, not in total)' : perfOnly ? '  (?perf=1 only, not in total)' : ''
  rows.push([f, (buf.length / 1024).toFixed(0), (gz / 1024).toFixed(0), tag])
}
rows.sort((a, b) => Number(b[2]) - Number(a[2]))
for (const [f, raw, gz, tag] of rows) console.log(`${gz.padStart(6)} KB gz  ${raw.padStart(6)} KB  ${f}${tag}`)
const hookAtStartup = [...startup].filter((f) => E2E_HOOK.test(f) || THEME_OPTION.test(f))

const totalKb = totalGz / 1024
const largestKb = largestGz / 1024
const startupKb = startupGz / 1024
const perChunk = checkChunkBudgets(counted, budgets)
for (const line of perChunk.lines) console.log(line)
console.log(`Startup JS: ${startupKb.toFixed(0)} KB gz, ${startupGz} B (budget ${budgets.startupJsGzipKB} KB; ${startup.size} files from index.html, the rest loads on demand)`)
console.log(`Startup CSS: ${(startupCssGz / 1024).toFixed(1)} KB gz, ${startupCssGz} B (budget ${budgets.startupCssGzipKB} KB; ${startupCss.join(', ')})`)
console.log(`Total JS: ${totalKb.toFixed(0)} KB gz, ${totalGz} B, without the e2e hook, theme options and ?perf=1 recorder (budget ${budgets.jsTotalGzipKB} KB); largest chunk ${largestKb.toFixed(0)} KB gz (budget ${budgets.jsLargestChunkGzipKB} KB)`)

// Before the exit below: a red main's figures count for the next PR too (#3023).
if (process.env.GITHUB_ACTIONS === 'true') {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
  try {
    console.log(bundleGate.recordLine({
      main: bundleGate.mainOf(git('cat-file', 'commit', 'HEAD'), git('rev-parse', 'HEAD').trim()),
      sizes: { total: totalGz, largest: largestGz, startup: startupGz, shared: perChunk.sharedGz, ...perChunk.worldSizes },
      ceilings: bundleGate.ceilings(budgets),
    }))
  } catch (e) {
    console.log(`No record for the merge gate: ${e.message}`)
  }
}

let ok = true
// The smoke's chunk routes (chunkRetry, the slow-chunk check) and the budgets find the level core by its name; rollup's folding once named it `waterfall-` (#2396, vite.config.ts pins it).
if (!chunkFiles.some((f) => /^LevelScene-[^/]*\.js$/.test(path.basename(f)))) {
  console.error('FAIL: no LevelScene-*.js chunk: the level core lost its name (vite.config.ts chunkFileNames), so the smoke\'s chunk routes never match it')
  ok = false
}
for (const failure of [...perChunk.failures, ...recorderFailures([...startup], counted)]) {
  console.error(`FAIL: ${failure}`)
  ok = false
}
if (totalKb > budgets.jsTotalGzipKB) {
  console.error(`FAIL: total JS over budget by ${(totalKb - budgets.jsTotalGzipKB).toFixed(0)} KB`)
  ok = false
}
if (largestKb > budgets.jsLargestChunkGzipKB) {
  console.error(`FAIL: largest chunk over budget by ${(largestKb - budgets.jsLargestChunkGzipKB).toFixed(0)} KB`)
  ok = false
}
if (startupKb > budgets.startupJsGzipKB) {
  console.error(`FAIL: startup JS over budget by ${(startupKb - budgets.startupJsGzipKB).toFixed(0)} KB (index.html loads it before the title; lazy-load what the title doesn't need)`)
  ok = false
}
if (!startupCss.length) {
  console.error('FAIL: no stylesheet in index.html: the title would show unstyled')
  ok = false
}
if (startupCssGz > budgets.startupCssGzipKB * 1024) {
  console.error(`FAIL: startup CSS over budget by ${(startupCssGz / 1024 - budgets.startupCssGzipKB).toFixed(1)} KB (it blocks the first paint; a lazy screen's rules belong in its own sheet, imported by playScreens.ts or menuScreens.ts)`)
  ok = false
}
if (hookAtStartup.length) {
  console.error(`FAIL: the e2e test hook or a theme option in the startup JS: ${hookAtStartup.join(', ')} (only ?e2e=1 / ?theme= load them, #1113, #1229)`)
  ok = false
}
if (recorderIn.length !== 1 || !RECORDER_CHUNK.test(recorderIn[0])) {
  console.error(`FAIL: the ?perf=1 recorder must be in startPerfRecorder-*.js alone, found in: ${recorderIn.join(', ') || 'no chunk'} (does code a level or the e2e hook loads import core/hitchLog.ts?)`)
  ok = false
}
if (orphans.length) {
  console.error(`FAIL: chunks neither index.html nor the e2e hook reaches: ${orphans.join(', ')} (check-bundle's import walk missed them)`)
  ok = false
}
if (leaks.length) {
  console.error(`FAIL: server-only leaderboard code in the browser bundle: ${leaks.join(', ')}`)
  ok = false
}
if (noteLeaks.length) {
  console.error(`FAIL: the gym blockout's notes in the browser bundle: ${noteLeaks.join(', ')} (vite.config.ts stripBlockoutNotes)`)
  ok = false
}
if (blockoutAtStartup.length) {
  console.error(`FAIL: the gym blockout in the startup JS: ${blockoutAtStartup.join(', ')} (level 6's ride is gymLevel.ts, in the gym world's chunk)`)
  ok = false
}
process.exit(ok ? 0 : 1)
