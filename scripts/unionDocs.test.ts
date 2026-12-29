// The docs .gitattributes merges with `merge=union` keep both sides' lines, so a line both sides edited comes back
// twice: as an exact copy, or as two versions of one table row or of one paragraph's opening line. This fails on any,
// so the Maintainer's fold (maintainer.md step 5) tidies it. Short prose lines (rules, headings, `---`) may repeat.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..')
const unionFiles = readFileSync(join(root, '.gitattributes'), 'utf8')
  .split('\n')
  .filter((l) => /\smerge=union\b/.test(l) && !l.trim().startsWith('#'))
  .map((l) => l.trim().split(/\s+/)[0])

/** Long lines that appear twice. */
export function exactDuplicates(text: string): string[] {
  const seen = new Set<string>()
  return text.split('\n').filter((l) => l.trim().length > 80).filter((l) => (seen.has(l) ? true : (seen.add(l), false)))
}

/** What names a row: its first cell's bold opening (the rest of the cell is what two edits change), or the whole cell. */
const rowKey = (line: string) => {
  const cell = line.split('|')[1]?.trim() ?? ''
  return /^\*\*[^*]+\*\*/.exec(cell)?.[0] ?? cell
}

/** Table rows whose name repeats within one table (a run of `|` lines): two versions of one row. */
export function repeatedRowKeys(text: string): string[] {
  const out: string[] = []
  let keys = new Set<string>()
  for (const line of text.split('\n')) {
    if (!line.trim().startsWith('|')) { keys = new Set(); continue }
    const key = rowKey(line)
    if (!key || /^:?-+:?$/.test(key)) continue
    if (keys.has(key)) out.push(key)
    keys.add(key)
  }
  return out
}

/** Paragraphs that open with the same "A `name` step" (e2e/README.md has one a smoke step): two versions of one. */
export function repeatedSteps(text: string): string[] {
  const names = [...text.matchAll(/^\s*An? `(\w+)` step\b/gm)].map((m) => m[1])
  return names.filter((n, i) => names.indexOf(n) !== i)
}

describe('union-merged docs', () => {
  it('lists the busy docs and leaves CODEMAP.md out (only the Maintainer's fold edits it)', () => {
    expect(unionFiles).toContain('docs/LEVEL-KIT.md')
    expect(unionFiles).not.toContain('docs/CODEMAP.md')
  })
  it('catches every shape a union merge leaves', () => {
    const row = '| level3 | a long enough row about the Floe and its standing waves, edited on one side of the merge only |'
    expect(exactDuplicates(`${row}\n${row}`)).toHaveLength(1)
    expect(repeatedRowKeys('| id | note |\n|---|---|\n| level3 | EDIT-A |\n| level3 | EDIT-B |')).toEqual(['level3'])
    expect(repeatedRowKeys('| **A long chain** (levels 2 to 8) | a |\n| **A long chain** (levels 2 to 10) | a |')).toEqual(['**A long chain**'])
    expect(repeatedSteps('A `dare` step (nightly) opens a link\nA `fair` step\nA `dare` step (nightly, #2) opens a link')).toEqual(['dare'])
    // Two tables may share first cells (LEVEL-KIT's Variety and Planned tables).
    expect(repeatedRowKeys('| level3 | a |\n\n| level3 | b |')).toEqual([])
  })
  it.each(unionFiles)('%s has no line or table row twice (a union merge kept both versions)', (file) => {
    const text = readFileSync(join(root, file), 'utf8')
    expect(exactDuplicates(text).map((d) => d.slice(0, 100))).toEqual([])
    expect(repeatedRowKeys(text)).toEqual([])
    expect(repeatedSteps(text)).toEqual([])
  })
})
