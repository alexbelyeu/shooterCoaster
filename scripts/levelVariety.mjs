#!/usr/bin/env node
/**
 * The cross-level variety table (docs/LEVEL-KIT.md "Variety table", #1359): one row per level, its cells terms from the
 * vocabulary above the table. `levelVariety.test.ts` (so `npm test`) fails on a term outside the vocabulary, and when two
 * levels share a boss mechanic, special mechanic or mid-run event that `scripts/levelVariety.baseline.json` doesn't list
 * (today's collisions). The baseline only shrinks: once a collision is gone the check fails until
 * `node scripts/levelVariety.mjs --update` drops it (it never adds one), so the next PR can't bring it back unnoticed. The
 * "Planned" table below it (the briefs' ideas, #1360) has no baseline: a planned idea another level has, planned or
 * shipped, fails. Each level also owns an enemy behaviour no other level has (#1607): a `formation-*` term is shared
 * by design and never counts; the baseline's "Enemy behaviours: no own" lists today's levels without one, and shrinks
 * the same way.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const DOC = join(ROOT, 'docs/LEVEL-KIT.md')
export const BASELINE = join(ROOT, 'scripts/levelVariety.baseline.json')

/** The table's term columns, by their header; the checked ones may not repeat across levels. */
export const COLUMNS = ['Ride elements', 'Enemy behaviours', 'Boss mechanic', 'Special mechanic', 'Mid-run event']
export const CHECKED = ['Boss mechanic', 'Special mechanic', 'Mid-run event']
const NONE = 'none'
/** The column every level must own a term in, and the baseline section listing the levels that don't yet. */
const OWN = 'Enemy behaviours'
export const NO_OWN = `${OWN}: no own`
/** Formations are shared on purpose: they never make a level's behaviours its own. */
const SHAREABLE = /^formation-/
const SECTION = '## Variety table'
const PLANNED = 'Planned'

/** The section's text, from its heading to the next `## `. */
function section(md) {
  const start = md.indexOf(`${SECTION}\n`)
  if (start < 0) throw new Error(`no "${SECTION}" section`)
  const end = md.indexOf('\n## ', start + SECTION.length)
  return md.slice(start, end < 0 ? undefined : end)
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
const terms = (cell) => cell.split(',').map((t) => t.replace(/`/g, '').trim()).filter(Boolean)

/** `{ vocabulary: { column: Set }, rows, planned }` from the doc's text, each row `{ level, column: string[] }` (`planned`: the checked columns only). */
export function parseVariety(md) {
  const text = section(md)
  const vocabulary = {}
  // A vocabulary bullet's wrapped lines are indented: fold them into it.
  for (const line of text.replace(/\n {2,}/g, ' ').split('\n')) {
    const m = /^- \*\*([^*]+)\*\*:(.*)$/.exec(line)
    if (m && COLUMNS.includes(m[1])) vocabulary[m[1]] = new Set([...m[2].matchAll(/`([^`]+)`/g)].map((t) => t[1]))
  }
  for (const c of COLUMNS) if (!vocabulary[c]) throw new Error(`no vocabulary line for "${c}"`)
  // Two tables, each a run of `|` lines: what is shipped (every column), then what the briefs plan (the checked ones).
  const tables = text.split(/\n(?!\|)/).map((b) => b.split('\n').filter((l) => l.startsWith('|'))).filter((t) => t.length > 2)
  const shipped = tables.find((t) => cells(t[0]).includes(COLUMNS[0]))
  if (!shipped) throw new Error('no table in the section')
  const plan = tables.find((t) => cells(t[0])[0] === PLANNED)
  if (!plan) throw new Error(`no "${PLANNED}" table in the section`)
  return { vocabulary, rows: tableRows(shipped, COLUMNS), planned: tableRows(plan, CHECKED) }
}

/** A table's rows as `{ level, column: string[] }` for `columns`, each found by its header. */
function tableRows(table, columns) {
  const header = cells(table[0])
  const at = Object.fromEntries(columns.map((c) => [c, header.indexOf(c)]))
  for (const c of columns) if (at[c] < 0) throw new Error(`no "${c}" column`)
  return table.slice(2).map((line) => {
    const row = cells(line)
    const level = /`(level\d+)`/.exec(row[0])?.[1]
    if (!level) throw new Error(`a row without a \`levelN\` id: ${line.slice(0, 60)}`)
    return { level, ...Object.fromEntries(columns.map((c) => [c, terms(row[at[c]] ?? '')])) }
  })
}

/** Each cell's terms outside its column's vocabulary (or empty: a cell says `none` when it has nothing). */
export function unknownTerms({ vocabulary, rows, planned = [] }) {
  const out = []
  for (const row of [...rows, ...planned]) {
    for (const c of COLUMNS.filter((col) => row[col])) {
      if (!row[c].length) out.push(`${row.level} ${c}: empty (write \`none\`)`)
      for (const t of row[c]) if (t !== NONE && !vocabulary[c].has(t)) out.push(`${row.level} ${c}: \`${t}\``)
    }
  }
  return out
}

/** `{ column: { term: [levels] } }`: every checked term more than one level has (`none` never collides). */
export function collisions(rows) {
  const out = {}
  for (const c of CHECKED) {
    const by = {}
    for (const row of rows) for (const t of new Set(row[c])) if (t !== NONE) (by[t] ??= []).push(row.level)
    const shared = Object.entries(by).filter(([, levels]) => levels.length > 1)
    if (shared.length) out[c] = Object.fromEntries(shared)
  }
  return out
}

/** The levels whose Enemy behaviours cell has no term (outside the shareable formations) that no other level has. */
export function withoutOwnBehaviour(rows) {
  const count = {}
  for (const row of rows) for (const t of new Set(row[OWN])) count[t] = (count[t] ?? 0) + 1
  const owns = (t) => t !== NONE && !SHAREABLE.test(t) && count[t] === 1
  return rows.filter((row) => !row[OWN].some(owns)).map((row) => row.level)
}

/** Against the baseline's "no own" list: `added`, levels without an own behaviour it doesn't list; `stale`, ones it lists that now have one. */
export function compareOwnToBaseline(levels, baseline) {
  const was = baseline[NO_OWN] ?? []
  return {
    added: levels.filter((l) => !was.includes(l)).map((l) => `${NO_OWN}: ${l}`),
    stale: was.filter((l) => !levels.includes(l)).map((l) => `${NO_OWN}: ${l} (now owns one)`),
  }
}

const levelNumber = (level) => Number(level.slice('level'.length))

/**
 * The briefs' planned ideas that another level has too, planned or shipped, each `column: term (levels)`. These have no
 * baseline: a brief that takes another level's idea changes before it is built (#1360).
 */
export function plannedCollisions(rows, planned) {
  const out = []
  for (const c of CHECKED) {
    const by = {}
    for (const row of planned) for (const t of row[c]) if (t !== NONE) (by[t] ??= new Set()).add(row.level)
    for (const row of rows) for (const t of row[c]) by[t]?.add(row.level)
    for (const [t, levels] of Object.entries(by)) {
      if (levels.size > 1) out.push(`${c}: \`${t}\` (${[...levels].sort((a, b) => levelNumber(a) - levelNumber(b)).join(', ')})`)
    }
  }
  return out
}

/**
 * Against the baseline: `added`, collisions (or levels in one) it doesn't list; `stale`, ones it lists that are gone
 * (shrink it with --update). Each is `column: term (levels)`.
 */
export function compareToBaseline(found, baseline) {
  const added = []
  const stale = []
  for (const c of CHECKED) {
    const now = found[c] ?? {}
    const was = baseline[c] ?? {}
    for (const [t, levels] of Object.entries(now)) {
      const extra = levels.filter((l) => !(was[t] ?? []).includes(l))
      if (extra.length) added.push(`${c}: \`${t}\` (${levels.join(', ')})`)
    }
    for (const [t, levels] of Object.entries(was)) {
      const gone = levels.filter((l) => !(now[t] ?? []).includes(l))
      if (gone.length) stale.push(`${c}: \`${t}\` (baseline ${levels.join(', ')}, now ${(now[t] ?? []).join(', ') || 'none'})`)
    }
  }
  return { added, stale }
}

/** The baseline cut down to what still collides and the levels still without an own behaviour (`noOwn`): never adds one. */
export function shrinkBaseline(found, baseline, noOwn = []) {
  const out = {}
  for (const c of CHECKED) {
    for (const [t, levels] of Object.entries(baseline[c] ?? {})) {
      const kept = levels.filter((l) => (found[c]?.[t] ?? []).includes(l))
      if (kept.length > 1) (out[c] ??= {})[t] = kept
    }
  }
  const own = (baseline[NO_OWN] ?? []).filter((l) => noOwn.includes(l))
  if (own.length) out[NO_OWN] = own
  return out
}

function main() {
  const { rows, planned } = parseVariety(readFileSync(DOC, 'utf8'))
  const found = collisions(rows)
  const noOwn = withoutOwnBehaviour(rows)
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'))
  if (process.argv.includes('--update')) {
    const next = shrinkBaseline(found, baseline, noOwn)
    writeFileSync(BASELINE, `${JSON.stringify(next, null, 2)}\n`)
    console.log('levelVariety: baseline shrunk to', JSON.stringify(next))
    return
  }
  const { added, stale } = compareToBaseline(found, baseline)
  const own = compareOwnToBaseline(noOwn, baseline)
  for (const a of added) console.error(`levelVariety: a new shared ${a}: change one of them (docs/LEVEL-KIT.md "Variety table")`)
  for (const a of own.added) console.error(`levelVariety: ${a}: give it an enemy behaviour no other level has (docs/LEVEL-KIT.md "Variety table")`)
  stale.push(...own.stale)
  for (const s of stale) console.error(`levelVariety: gone ${s}: run node scripts/levelVariety.mjs --update`)
  const clash = plannedCollisions(rows, planned)
  for (const p of clash) console.error(`levelVariety: a planned ${p}: change one of them (docs/LEVEL-KIT.md "Variety table")`)
  if (added.length || own.added.length || stale.length || clash.length) process.exit(1)
  console.log('levelVariety: ok')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
