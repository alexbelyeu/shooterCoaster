import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { getAllLevels } from '../LevelRegistry'

const files = readdirSync(__dirname).filter((f) => f !== 'shared.ts' && !f.endsWith('.test.ts'))

describe('level configs (#2654)', () => {
  it('each level is its own file, named by its id, and the registry lists every one', () => {
    expect(files.sort()).toEqual(getAllLevels().map((l) => `${l.id}.ts`).sort())
  })

  it.each(files)('%s imports no other level and not the registry', (file) => {
    const specs = [...readFileSync(join(__dirname, file), 'utf8').matchAll(/from '([^']+)'/g)].map(([, spec]) => spec)
    expect(specs.filter((s) => s !== './shared' && /^\.\/|\/configs\/|LevelRegistry$/.test(s))).toEqual([])
  })
})
