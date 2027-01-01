import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import gate from './bundleGate.cjs'

const KB = 1024
type Sizes = Record<string, number>
const CEILINGS = { shared: 500 * KB, 'world-gym': 55 * KB }
const main = (shared: number, over: Sizes = {}) => ({ sizes: { shared, 'world-gym': 50 * KB, ...over }, ceilings: CEILINGS })
const keys = (over: { key: string }[]) => over.map((o) => o.key)

describe('overBudget', () => {
  const then = main(498 * KB)
  const adds = (bytes: number, over: Sizes = {}) => main(498 * KB + bytes, over)

  it('two PRs that fit together: nothing over', () => {
    expect(gate.overBudget(adds(KB), then, main(498.5 * KB))).toEqual([])
  })

  it('two PRs that each fit but not together: names the budget and the figures', () => {
    const over = gate.overBudget(adds(1.5 * KB), then, main(499.5 * KB))
    expect(over).toEqual([{ key: 'shared', size: 501 * KB, ceiling: 500 * KB, added: 1.5 * KB, grown: 1.5 * KB, margin: gate.MARGIN }])
    expect(gate.overLine(over[0])).toBe("shared JS: about 501.00 KB gz, budget 500.00 KB (this PR adds 1.50 KB; `main` changed by 1.50 KB since this PR's CI run)")
  })

  it('keeps MARGIN free when both grew, never more than either added', () => {
    const near = (added: number, grown: number, left: number) =>
      keys(gate.overBudget({ ...then, sizes: { ...then.sizes, shared: 500 * KB - left - grown } }, main(500 * KB - left - grown - added), main(500 * KB - left - added)))
    expect(near(KB, KB, gate.MARGIN - 1)).toEqual(['shared'])
    expect(near(KB, KB, gate.MARGIN)).toEqual([])
    expect(near(3, KB, 5)).toEqual([])
    expect(near(KB, 0, 0)).toEqual([])
  })

  it("keeps WOBBLE free once main has moved, though this chunk didn't grow: #3312 merged with a byte free and came out 2 over", () => {
    const at = (gym: number, mine: number) => ({ sizes: { 'world-gym': gym, 'world-mine': mine }, ceilings: { 'world-gym': 56320, 'world-mine': 36864 } })
    const [held] = gate.overBudget(at(56319, 36789), at(56299, 36790), at(56296, 36789))
    expect(held).toMatchObject({ key: 'world-gym', margin: gate.WOBBLE })
    expect(gate.overLine(held)).toContain('inside the 10-byte margin (')
    expect(gate.overBudget(at(56319, 36789), at(56299, 36790), at(56299, 36790))).toEqual([])
    expect(gate.overBudget(at(56319, 36789), at(56315, 36790), at(56315, 36789))).toEqual([])
  })

  it('says when only the margin is short', () => {
    const [near] = gate.overBudget(adds(KB), then, main(499 * KB - 10))
    expect(gate.overLine(near)).toContain('budget 500.00 KB, inside the 100-byte margin (')
  })

  it('a budget raised on main, or by the PR, counts as raised', () => {
    const now = main(499.5 * KB)
    const raised = { ...CEILINGS, shared: 502 * KB }
    expect(gate.overBudget(adds(1.5 * KB), then, { ...now, ceilings: raised })).toEqual([])
    expect(gate.overBudget({ ...adds(1.5 * KB), ceilings: raised }, then, now)).toEqual([])
  })

  it('a budget lowered on main holds a PR that fitted the old one', () => {
    expect(keys(gate.overBudget(adds(KB), then, { ...then, ceilings: { ...CEILINGS, shared: 498.5 * KB } }))).toEqual(['shared'])
  })

  it('a revert on main makes room, and a PR that is itself a revert is never held', () => {
    expect(gate.overBudget(adds(1.5 * KB), then, main(497 * KB))).toEqual([])
    expect(gate.overBudget(adds(-KB), then, main(502 * KB))).toEqual([])
  })

  it('main already over holds a PR that adds to it, not one that only wobbles or grows another chunk', () => {
    const red = main(500.2 * KB)
    expect(keys(gate.overBudget(adds(KB), then, red))).toEqual(['shared'])
    expect(gate.overBudget(adds(12, { 'world-gym': 51 * KB }), then, red)).toEqual([])
  })
})

describe('mainSizer', () => {
  const commits = ['d', 'c', 'b', 'a'].map((sha) => ({ sha }))
  const rec = (on: string, shared: number) => ({ main: on, sizes: { shared }, ceilings: { shared: 500 } })
  const sizer = (built: Record<string, object>, merged: Record<string, object> = {}) =>
    gate.mainSizer(commits, { builtOn: async ({ sha }: { sha: string }) => built[sha] ?? null, mergedAs: async ({ sha }: { sha: string }) => merged[sha] ?? null })

  it("takes a commit's own CI run", async () => {
    expect(await sizer({ d: rec('d', 140), a: rec('a', 100) })('d')).toEqual({ shared: 140 })
  })

  it('adds up the PRs merged since the last measured commit, each against the main it was built on', async () => {
    const sizes = sizer({ a: rec('a', 100) }, { b: rec('a', 110), c: rec('a', 105), d: rec('b', 90) })
    expect(await sizes('b')).toEqual({ shared: 110 })
    expect(await sizes('c')).toEqual({ shared: 115 })
    expect(await sizes('d')).toEqual({ shared: 95 })
  })

  it('a merge with no record, or one built on a commit it does not know, adds nothing', async () => {
    expect(await sizer({ a: rec('a', 100) }, { c: rec('gone', 300), d: rec('d', 300) })('d')).toEqual({ shared: 100 })
  })

  it('is null with nothing measured, or for a commit not in the list', async () => {
    expect(await sizer({}, { b: rec('a', 110) })('d')).toBeNull()
    expect(await sizer({ a: rec('a', 100) })('gone')).toBeNull()
  })
})

describe('the record', () => {
  const record = { main: 'a'.repeat(40), sizes: { shared: 1 }, ceilings: { shared: 2 } }
  const [, title, message] = /^::notice title=(.*?)::(.*)$/.exec(gate.recordLine(record)) ?? []

  it('comes back from the annotation GitHub makes of it', () => {
    expect(gate.readRecord([{ title: '', message: 'Node.js 20 is deprecated' }, { title, message }])).toEqual(record)
  })

  it('missing or unreadable is null', () => {
    expect(gate.readRecord([])).toBeNull()
    for (const bad of ['{', 'null', '{}', '{"main":"a","sizes":{},"ceilings":{"shared":1}}', '{"main":"a","sizes":{"shared":"1"},"ceilings":{"shared":1}}']) {
      expect(gate.readRecord([{ title, message: bad }]), bad).toBeNull()
    }
  })

  it("a PR's build stands on its merge commit's first parent, main's on itself", () => {
    const [head, base, tip] = ['e', 'a', 'b'].map((c) => c.repeat(40))
    expect(gate.mainOf(`tree x\nparent ${base}\nparent ${tip}\nauthor y\n\nMerge\n\nparent ${tip}`, head)).toBe(base)
    expect(gate.mainOf(`tree x\nparent ${base}\nauthor y\n\nfeat`, head)).toBe(head)
  })

  it('has a ceiling for every download budget in budgets.json', () => {
    const budgets = JSON.parse(readFileSync(new URL('../budgets.json', import.meta.url), 'utf8'))
    const worlds = Object.keys(budgets.worldChunkGzipKB).filter((k) => k !== '_comment').map((k) => `world-${k}`)
    const ceilings = gate.ceilings(budgets)
    expect(Object.keys(ceilings).sort()).toEqual(['largest', 'shared', 'startup', 'total', ...worlds].sort())
    expect(Object.values(ceilings).every(Number.isFinite)).toBe(true)
  })

  it("reads the check run of ci.yml's job that runs check:bundle", () => {
    const yml = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
    const job = yml.slice(yml.indexOf(`name: ${gate.RECORD_CHECK}\n`)).split(/\n {2}\w+:\n/)[0]
    expect(job).toContain('npm run check:bundle')
  })
})
