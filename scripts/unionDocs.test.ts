// The docs .gitattributes merges with `merge=union` keep both sides' lines, so a line both sides
// edited comes back twice. This fails on a duplicated long line, so the Maintainer's fold (maintainer.md
// step 5) tidies it; short lines (table rules, headings, `---`) may repeat.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..')
const unionFiles = readFileSync(join(root, '.gitattributes'), 'utf8')
  .split('\n')
  .filter((l) => /\smerge=union\b/.test(l) && !l.trim().startsWith('#'))
  .map((l) => l.trim().split(/\s+/)[0])

describe('union-merged docs', () => {
  it('lists the busy docs and leaves CODEMAP.md out (its rows are single long lines)', () => {
    expect(unionFiles).toContain('docs/LEVEL-KIT.md')
    expect(unionFiles).not.toContain('docs/CODEMAP.md')
  })
  it.each(unionFiles)('%s has no line twice (a union merge kept both versions)', (file) => {
    const lines = readFileSync(join(root, file), 'utf8').split('\n').filter((l) => l.trim().length > 80)
    const seen = new Set<string>()
    const dups = lines.filter((l) => (seen.has(l) ? true : (seen.add(l), false)))
    expect(dups.map((d) => d.slice(0, 100))).toEqual([])
  })
})
