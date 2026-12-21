import { describe, expect, it } from 'vitest'
import { parseAst } from 'rollup/parseAst'
import { constToLet } from './constToLet.mjs'

const swap = (code: string) => constToLet(code, parseAst(code))

describe('constToLet', () => {
  it('swaps the declarations inside functions, nested ones and loop heads included', () => {
    expect(swap('function f() { const { c } = d; for (const e of c) g(() => { const h = e; return h }) }')).toBe(
      'function f() { let { c } = d; for (let e of c) g(() => { let h = e; return h }) }',
    )
  })

  it('keeps a module-level const', () => {
    expect(swap('export const a = 1, b = () => { const c = 2; return c }')).toBe('export const a = 1, b = () => { let c = 2; return c }')
  })

  it('leaves the word alone in strings, shaders, comments and names', () => {
    const src = "() => { /* const x */ let s = 'const y = 1', glsl = `const float z = ${constant}.0;`, o = { const: 1 } }"
    expect(swap(src)).toBe(src)
  })

  it('still swaps a declaration inside a template expression', () => {
    expect(swap('let s = `const float a = ${(() => { const b = 1; return b })()};`')).toBe(
      'let s = `const float a = ${(() => { let b = 1; return b })()};`',
    )
  })
})
