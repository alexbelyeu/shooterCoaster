import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { UNUSED_SHADER_DEFINES, cutUnusedThree, foldUnusedDefines } from './threeCuts.mjs'

const src = execSync('git ls-files src', { encoding: 'utf8' })
  .split('\n')
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n')
const three = fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'), 'utf8')
const cut = cutUnusedThree(three)

const shaders = (code: string) =>
  new Map([...code.matchAll(/\n(?:const|var) ([\w$]+) = ("(?:[^"\\\n]|\\.)*");/g)].map((m) => [m[1], JSON.parse(m[2]) as string]))

/** The lines a GLSL compiler keeps under `defines`; a name with no value there counts as 0 in a comparison. */
function preprocess(glsl: string, defines: Record<string, number>): string[] {
  const holds = (expr: string) => {
    const js = expr
      .replace(/defined\s*\(\s*(\w+)\s*\)/g, (_m, name: string) => String(name in defines))
      .replace(/\b[A-Z]\w*\b/g, (name) => String(defines[name] ?? 0))
    return Boolean(new Function(`return (${js})`)())
  }
  const open: { live: boolean; done: boolean }[] = []
  return glsl.split('\n').filter((line) => {
    const [, directive, rest = ''] = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b(.*)$/.exec(line) ?? []
    if (!directive) return line.trim() !== '' && open.every((o) => o.live)
    if (directive === 'endif') open.pop()
    else if (directive.startsWith('if')) {
      const live = directive === 'if' ? holds(rest) : rest.trim() in defines === (directive === 'ifdef')
      open.push({ live, done: live })
    } else {
      const top = open[open.length - 1]
      top.live = !top.done && (directive === 'else' || holds(rest))
      top.done ||= top.live
    }
    return false
  })
}

describe('three cuts', () => {
  it.each(Object.entries(UNUSED_SHADER_DEFINES))('src/ never turns on %s: if it now does, take its line out of UNUSED_SHADER_DEFINES', (_define, use) => {
    expect(src.match(use)?.[0]).toBeUndefined()
  })

  it('src/ never opens a WebXR session', () => {
    expect(src.match(/\.xr\b|navigator\.xr/)?.[0]).toBeUndefined()
  })

  it('leaves every shader the same program under the defines the game can have', () => {
    const before = shaders(three)
    const after = shaders(cut)
    const names = [...new Set([...before.values()].join('\n').match(/\b[A-Z][A-Z_\d]{2,}\b/g))].filter((n) => !(n in UNUSED_SHADER_DEFINES))
    // Every define on, every one off, and forty mixes of them.
    const mixes = Array.from({ length: 42 }, (_, i) =>
      Object.fromEntries(names.filter((_n, j) => i === 0 || (i > 1 && (j * 7919 + i * 104729) % 97 < 48)).map((n) => [n, 1])),
    )
    let shorter = 0
    for (const [name, glsl] of before) {
      const folded = after.get(name)
      if (folded === undefined || folded === glsl) continue
      shorter++
      for (const defines of mixes) expect(preprocess(folded, defines), name).toEqual(preprocess(glsl, defines))
    }
    expect(shorter).toBeGreaterThan(40)
    expect(three.length - cut.length).toBeGreaterThan(60_000)
  })

  it('folds a condition it can settle and keeps one that turns on something else', () => {
    expect(foldUnusedDefines('#ifdef USE_SHEEN\na\n#else\nb\n#endif')).toBe('b')
    expect(foldUnusedDefines('#ifndef USE_SHEEN\na\n#endif')).toBe('a')
    expect(foldUnusedDefines('#if defined( USE_SHEEN ) && NUM_X > 0\na\n#endif\nb')).toBe('b')
    const kept = '#if defined( USE_SHEEN ) || defined( USE_MAP )\na\n#endif'
    expect(foldUnusedDefines(kept)).toBe(kept)
  })

  it("throws when three's build has moved", () => {
    expect(() => cutUnusedThree('')).toThrow('no shader chunks')
    expect(() => cutUnusedThree(three.replace('\nclass WebXRManager ', '\nclass XRManager '))).toThrow('WebXRManager')
  })
})
