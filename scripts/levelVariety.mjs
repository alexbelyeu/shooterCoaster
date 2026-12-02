#!/usr/bin/env node
/**
 * The cross-level variety table (docs/LEVEL-KIT.md "Variety table", #1359): one row per level, its cells terms from the
 * vocabulary above the table. `levelVariety.test.ts` (so `npm test`) fails on a term outside the vocabulary, and when two
 * levels share a boss mechanic, special mechanic or mid-run event that `scripts/levelVariety.baseline.json` doesn't list
 * (today's collisions). The baseline only shrinks: once a collision is gone the check fails until
 * `node scripts/levelVariety.mjs --update` drops it (it never adds one), so the next PR can't bring it back unnoticed.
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
const SECTION = '## Variety table'

/** The section's text, from its heading to the next `## `. */
function section(md) {
  const start = md.indexOf(`${SECTION}\n`)
  if (start < 0) throw new Error(`no "${SECTION}" section`)
  const end = md.indexOf('\n## ', start + SECTION.length)
  return md.slice(start, end < 0 ? undefined : end)
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
const terms = (cell) => cell.split(',').map((t) => t.replace(/`/g, '').trim()).filter(Boolean)

/** `{ vocabulary: { column: Set }, rows: [{ level, column: string[] }] }` from the doc's text. */
export function parseVariety(md) {
  const text = section(md)
  const vocabulary = {}
  // A vocabulary bullet's wrapped lines are indented: fold them into it.
  for (const line of text.replace(/\n {2,}/g, ' ').split('\n')) {
    const m = /^- \*\*([^*]+)\*\*:(.*)$/.exec(line)
    if (m && COLUMNS.includes(m[1])) vocabulary[m[1]] = new Set([...m[2].matchAll(/`([^`]+)`/g)].map((t) => t[1]))
  }
  const table = text.split('\n').filter((l) => l.startsWith('|'))
  if (table.length < 3) throw new Error('no table in the section')
  const header = cells(table[0])
  const at = Object.fromEntries(COLUMNS.map((c) => [c, header.indexOf(c)]))
  for (const c of COLUMNS) {
    if (at[c] < 0) throw new Error(`no "${c}" column`)
    if (!vocabulary[c]) throw new Error(`no vocabulary line for "${c}"`)
  }
  const rows = table.slice(2).map((line) => {
    const row = cells(line)
    const level = /`(level\d+)`/.exec(row[0])?.[1]
    if (!level) throw new Error(`a row without a \`levelN\` id: ${line.slice(0, 60)}`)
    return { level, ...Object.fromEntries(COLUMNS.map((c) => [c, terms(row[at[c]] ?? '')])) }
  })
  return { vocabulary, rows }
}

/** Each cell's terms outside its column's vocabulary (or empty: a cell says `none` when it has nothing). */
export function unknownTerms({ vocabulary, rows }) {
  const out = []
  for (const row of rows) {
    for (const c of COLUMNS) {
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

/** The baseline cut down to what still collides: never adds a collision or a level. */
export function shrinkBaseline(found, baseline) {
  const out = {}
  for (const c of CHECKED) {
    for (const [t, levels] of Object.entries(baseline[c] ?? {})) {
      const kept = levels.filter((l) => (found[c]?.[t] ?? []).includes(l))
      if (kept.length > 1) (out[c] ??= {})[t] = kept
    }
  }
  return out
}

function main() {
  const { rows } = parseVariety(readFileSync(DOC, 'utf8'))
  const found = collisions(rows)
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'))
  if (process.argv.includes('--update')) {
    const next = shrinkBaseline(found, baseline)
    writeFileSync(BASELINE, `${JSON.stringify(next, null, 2)}\n`)
    console.log('levelVariety: baseline shrunk to', JSON.stringify(next))
    return
  }
  const { added, stale } = compareToBaseline(found, baseline)
  for (const a of added) console.error(`levelVariety: a new shared ${a}: change one of them (docs/LEVEL-KIT.md "Variety table")`)
  for (const s of stale) console.error(`levelVariety: gone ${s}: run node scripts/levelVariety.mjs --update`)
  if (added.length || stale.length) process.exit(1)
  console.log('levelVariety: ok')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
