import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readsGlob } from './vitestGlobCache'

describe('readsGlob', () => {
  it('sees the plain and the typed glob', () => {
    expect(readsGlob("import.meta.glob('./themes/*.scrim')")).toBe(true)
    expect(readsGlob("import.meta.glob<string>('./themes/*.scrim', { query: '?raw' })")).toBe(true)
    expect(readsGlob('import.meta.glob<Readonly<Record<string, X>>>(\n  "./a/*.ts")')).toBe(true)
  })

  it('ignores a module without one', () => {
    expect(readsGlob('import.meta.env.DEV')).toBe(false)
    expect(readsGlob('const globber = 1')).toBe(false)
  })

  it('catches the typed globs that decide what the game ships', () => {
    // Vitest's own bailout only matches `import.meta.glob(`; these two are the ones it missed (#1558).
    for (const file of ['src/audio/scores/index.ts', 'src/levels/shippedLevels.ts']) {
      expect(readsGlob(readFileSync(file, 'utf8')), file).toBe(true)
    }
  })
})
