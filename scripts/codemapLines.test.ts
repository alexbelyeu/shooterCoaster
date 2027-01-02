// The code map stays readable by lookup (#3022): one fact a line, short, and the nightly fold can't grow the wall back.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error untyped script module
import { answer, areaFor, factLines, foldFacts, formatMap, MAX_ANSWER, MAX_LINE, parseFact, parseMap, sentences } from './codemapLines.mjs'

const root = join(__dirname, '..')
const md = readFileSync(join(root, 'docs/CODEMAP.md'), 'utf8')
type Area = { heading: string; paths: string[]; lines: string[] }
const { areas } = parseMap(md) as { areas: Area[] }
const facts = areas.flatMap((a) => a.lines)

describe('docs/CODEMAP.md', () => {
  it('has one fact a line, each opening with the file it is about', () => {
    expect(facts.length).toBeGreaterThan(1000)
    expect(facts.filter((l) => !parseFact(l))).toEqual([])
  })
  it(`has no line over ${MAX_LINE} characters`, () => {
    expect(md.split('\n').filter((l) => l.length > MAX_LINE).map((l) => l.slice(0, 80))).toEqual([])
  })
  it('reads and writes back unchanged, so a fold touches only what it adds', () => {
    expect(formatMap(parseMap(md))).toBe(md)
  })
  it.each(['src/levels/environments', 'src/entities/bosses', 'src/combat', 'e2e/steps', 'src/ui', 'src/entities/bosses/bossModel.ts'])(
    'a lookup of %s answers in under 15 KB',
    (path) => {
      const out = execFileSync('node', [join(root, 'scripts/codemap.mjs'), path], { encoding: 'utf8' })
      expect(out).toContain(path)
      expect(Buffer.byteLength(out)).toBeLessThan(15_000)
    },
  )
})

describe('cutting a fact', () => {
  it('ends a sentence at a full stop outside brackets and backticks, never at e.g.', () => {
    expect(sentences('One (a. B) here. Two, e.g. this `x. y`. Three')).toEqual(['One (a. B) here.', 'Two, e.g. this `x. y`.', 'Three'])
  })
  it('cuts a long one into lines within the limit, losing no word and naming the file on each', () => {
    const text = Array.from({ length: 300 }, (_, i) => `word${i}${i % 9 ? '' : ';'}`).join(' ')
    const lines = factLines('`src/a.ts`', text) as string[]
    expect(lines.length).toBeGreaterThan(1)
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(MAX_LINE)
    expect(lines.map((l) => parseFact(l).text.replace(/^… /, '')).join(' ')).toBe(text)
  })
})

describe('the fold', () => {
  const map = parseMap('# Map\n\n## `src/a/`\n\n- `src/a/x.ts`: one.\n- `src/a/y.ts`: two.\n\n## `src/`\n\n- `src/z.ts`: three.\n')
  it('puts a fact after the last one about its file, else at the end of its area, and cuts a long one', () => {
    const [a, rest] = foldFacts(map, `- \`src/a/x.ts\`: new.\n\`src/a/\`: no dash.\n- \`src/q.ts\`: ${'long; '.repeat(200)}end`).areas as Area[]
    expect(a.lines).toEqual(['- `src/a/x.ts`: one.', '- `src/a/x.ts`: new.', '- `src/a/y.ts`: two.', '- `src/a/`: no dash.'])
    expect(rest.lines.length).toBeGreaterThan(2)
    expect(rest.lines.every((l) => l.length <= MAX_LINE)).toBe(true)
  })
  it('refuses what is not a fact, or belongs nowhere', () => {
    expect(() => foldFacts(map, 'some prose')).toThrow('not a fact')
    expect(() => foldFacts(map, '- `nowhere/x.ts`: a')).toThrow('no area')
  })
  it('takes every inbox file as it stands, so the nightly fold never stops on one', () => {
    const dir = join(root, 'docs/agents/codemap-inbox')
    const refused = readdirSync(dir)
      .filter((f) => f.endsWith('.md') && f !== 'README.md')
      .flatMap((f) => {
        try {
          foldFacts(parseMap(md), readFileSync(join(dir, f), 'utf8'))
          return []
        } catch (e) {
          return [`${f}: ${(e as Error).message}`]
        }
      })
    expect(refused).toEqual([])
  })
  it('finds a home in the real map for the paths inbox files use', () => {
    const home = (p: string) => (areaFor(areas, p) as Area).paths[0]
    expect(home('src/levels/environments/biomes/mine/mineLayout.ts')).toBe('src/levels/environments/')
    expect(home('src/combat/ghostTrack.hot.ts')).toBe('src/combat/ghost*.ts')
    expect(home('src/entities/spawning/')).toMatch(/^src\/entities\//)
    expect(home('src/levels/configs/level10.ts')).toMatch(/^src\/levels\//)
    expect(home('scripts/newThing.mjs')).toBe('e2e/')
  })
})

describe('a lookup', () => {
  const many = Array.from({ length: 200 }, (_, i) => `- \`src/ui/f${i % 4}.ts\`: fact ${i} ${'x'.repeat(200)}`)
  it('prints the facts that name every word, a file by its bare name too', () => {
    const few = ['- `src/a/x.ts`: holds the Medusa.', '- `src/b.ts`: reads `x.ts`.', '- `src/c.ts`: nothing.']
    expect(answer(few, ['src/a/x.ts'])).toEqual(few.slice(0, 2))
    expect(answer(few, ['src', 'medusa'])).toEqual(few.slice(0, 1))
    expect(answer(few, ['src/zzz'])).toEqual(['no fact names src/zzz'])
  })
  it('counts by file when a folder has too many, and prints what fits of a file', () => {
    expect(answer(many, ['src/ui']).slice(1)).toEqual([0, 1, 2, 3].map((i) => `50\tsrc/ui/f${i}.ts`))
    const out = answer(Array.from({ length: 200 }, () => many[0]), ['src/ui/f0.ts']) as string[]
    expect(Buffer.byteLength(out.join('\n'))).toBeLessThanOrEqual(MAX_ANSWER)
    expect(out.at(-1)).toMatch(/^\d+ more facts/)
  })
})
