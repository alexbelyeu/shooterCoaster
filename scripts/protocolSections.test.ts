// Roles read only their slices of docs/agents/PROTOCOL.md through `sed -n '/^## <heading>/,/^## <heading>/p'`
// (runbooks/README.md). A renamed heading would make that slice silently empty: this holds every heading those
// commands name to a real one.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..')
const headings = new Set(readFileSync(join(root, 'docs/agents/PROTOCOL.md'), 'utf8').split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3).trim()))
const docs = [
  ...readdirSync(join(root, '.claude/agents')).map((f) => join('.claude/agents', f)),
  ...readdirSync(join(root, 'docs/agents/runbooks')).map((f) => join('docs/agents/runbooks', f)),
].filter((f) => f.endsWith('.md'))

const named = docs.flatMap((f) => {
  const text = readFileSync(join(root, f), 'utf8')
  return [...text.matchAll(/sed -n '([^']*)' docs\/agents\/PROTOCOL\.md/g)].flatMap((m) =>
    [...m[1].matchAll(/\/\^## ([^/]+)\//g)].map((h) => ({ file: f, heading: h[1].trim() })))
})

describe('PROTOCOL.md slices', () => {
  it('some role reads PROTOCOL.md by section', () => expect(named.length).toBeGreaterThan(0))
  it('every heading a role slices by exists', () => {
    const missing = named.filter((n) => ![...headings].some((h) => h.startsWith(n.heading)))
    expect(missing).toEqual([])
  })
})
