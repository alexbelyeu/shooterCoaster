import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const E2E = import.meta.dirname
const STEPS = path.join(E2E, 'steps')
const modules = fs.readdirSync(STEPS).filter((f) => f.endsWith('.mjs')).map((f) => path.join(STEPS, f))

/** The files a module imports (or re-exports from) by relative path. */
const importsOf = (file: string) =>
  [...fs.readFileSync(file, 'utf8').matchAll(/^(?:import|export|\})[^'"\n]*?['"](\.[^'"]+)['"]/gm)].map((m) => path.resolve(path.dirname(file), m[1]))

/** The first import circle found, as file names, or null. */
function findCircle(graph: Map<string, string[]>) {
  const done = new Set<string>()
  const visit = (file: string, trail: string[]): string[] | null => {
    if (trail.includes(file)) return [...trail.slice(trail.indexOf(file)), file].map((f) => path.basename(f))
    if (done.has(file)) return null
    for (const next of graph.get(file) ?? []) {
      const circle = visit(next, [...trail, file])
      if (circle) return circle
    }
    done.add(file)
    return null
  }
  for (const file of graph.keys()) {
    const circle = visit(file, [])
    if (circle) return circle
  }
  return null
}

describe('e2e/steps imports', () => {
  const graph = new Map(modules.map((f) => [f, importsOf(f)]))

  it('reads the imports, and finds a circle when there is one', () => {
    expect(graph.get(path.join(STEPS, 'ride.mjs'))).toContain(path.join(E2E, 'smokeConfig.mjs'))
    expect(findCircle(new Map([['a', ['b']], ['b', ['c']], ['c', ['b']]]))).toEqual(['b', 'c', 'b'])
  })

  it('has no circle between step modules', () => {
    expect(findCircle(graph)).toBeNull()
  })

  it('never imports smoke.mjs', () => {
    const smoke = path.join(E2E, 'smoke.mjs')
    expect(modules.filter((f) => graph.get(f)?.includes(smoke))).toEqual([])
  })
})
