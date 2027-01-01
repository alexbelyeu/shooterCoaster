import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const RULE = '@typescript-eslint/no-restricted-imports'
const eslint = new ESLint()

async function banned(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.filter((m) => m.ruleId === RULE).length
}

describe('test-only modules stay out of game code (eslint.config.js, #3340)', () => {
  it.each([
    ['src/main.tsx', './testing/e2eDefaults'],
    ['src/ui/screens/LevelSelectScreen.tsx', '@/testing/previewWorlds'],
    ['src/testing/e2eState.ts', './e2eDefaults'],
    ['src/audio/scrim/player.ts', './spareInstruments'],
    ['src/audio/scores/index.ts', '../scrim/spareInstruments'],
    ['src/audio/sfx.ts', '@/testing/audioRender'],
  ])('%s cannot import %s', async (file, source) => {
    expect(await banned(file, `import { x } from '${source}'\nx()`)).toBe(1)
    expect(await banned(file, `import type { X } from '${source}'\nexport type Y = X`)).toBe(0)
    expect(await banned(file, `void import('${source}')`)).toBe(0)
  })

  it.each([
    ['src/testing/e2eHook.tsx', './e2eDefaults'],
    ['src/testing/hooks/waves.ts', '../e2eDefaults'],
    ['src/testing/e2eDefaults.ts', './previewWorlds'],
    ['src/testing/audioRender.ts', '@/audio/scrim/spareInstruments'],
    ['src/audio/scrim/palette.test.ts', './spareInstruments'],
  ])('%s may import %s', async (file, source) => {
    expect(await banned(file, `import { x } from '${source}'\nx()`)).toBe(0)
  })

  it('the exempt files keep the other bans', async () => {
    expect(await banned('src/testing/hooks/waves.ts', "import { motion } from 'framer-motion'\nmotion()")).toBe(1)
    expect(await banned('src/audio/scrim/palette.test.ts', "import { x } from '@/testing/e2eHook'\nx()")).toBe(1)
  })
})
