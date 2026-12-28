import { describe, expect, it } from 'vitest'
import { minify } from 'terser'
import { parseAst } from 'rollup/parseAst'
import { linkNames, renameLinks, uniqueNames } from './linkNames.mjs'

const relink = async (code: string) =>
  (await minify(code, { module: true, compress: false, nameCache: { vars: { props: linkNames(parseAst(code)) }, props: { props: {} } } })).code

describe('linkNames (#2222)', () => {
  it('names imports and exports after what the chunks call them', async () => {
    expect(await relink('import{de as a,a0 as i}from"./x.js";const c=a+i;export{c as t};')).toBe('import{de,a0}from"./x.js";const t=de+a0;export{t};')
  })

  it('gives a name two chunks share to the first import only', () => {
    expect(linkNames(parseAst('import{r as a}from"./x.js";import{r as b,s as c}from"./y.js";'))).toEqual({ $a: 'r', $c: 's' })
  })

  it('leaves default, namespace, reserved and longer names alone', () => {
    expect(linkNames(parseAst('import d,{if as a,Canvas as b}from"./x.js";import*as n from"./y.js";const e=1;export{e as default};'))).toEqual({})
  })

  it('keeps an inner variable that had the shared name apart from it', async () => {
    const out = await relink('import{e as a}from"./x.js";export const go=e=>a(e);')
    expect(out).toMatch(/import\{e\}/)
    expect(out).toMatch(/=(\w)=>e\(\1\)/)
    expect(out).not.toMatch(/=e=>/)
  })
})

const chunk = (name: string, exports: string[], importedBindings: Record<string, string[]> = {}) => ({ name, fileName: `${name}.js`, exports, importedBindings })

describe('uniqueNames (#2851)', () => {
  const chunks = [
    chunk('kit', ['a', 'b', 'themesReady']),
    chunk('level', ['a', 'b'], { 'kit.js': ['a'] }),
    chunk('three', ['A', 'a']),
    chunk('world', ['world'], { 'kit.js': ['a', 'b'], 'level.js': ['b'], 'three.js': ['a'] }),
  ]
  const names = uniqueNames(chunks, (c) => c.name === 'three')

  it('gives every short export its own name, the most imported first', () => {
    expect(names).toEqual({ 'kit.js|a': 'B', 'kit.js|b': 'C', 'level.js|b': 'D', 'level.js|a': 'E' })
  })

  it('goes on to two letters, never a keyword or a kept name', () => {
    const many = Array.from({ length: 2000 }, (_, i) => chunk(`c${i}`, ['a']))
    const given = Object.values(uniqueNames([...many, chunk('kept', ['ea'])], (c) => c.name === 'kept'))
    expect(new Set(given).size).toBe(2000)
    for (const taken of ['do', 'if', 'in', 'ea']) expect(given).not.toContain(taken)
  })
})

describe('renameLinks (#2851)', () => {
  const names = { 'x.js|a': 'B', 'x.js|b': 'A', 'me.js|a': 'C' }
  const rename = (code: string) => renameLinks(code, parseAst(code), 'me.js', names, (source) => source.slice(2))

  it('renames imports and exports, in name order', () => {
    expect(rename('import{a as e,b}from"./x.js";let t=e+b;export{t as a};').code).toBe('import{A as b,B as e}from"./x.js";let t=e+b;export{t as C};')
  })

  it('leaves a list with no new name as it was', () => {
    const code = 'import{c,a as e}from"./y.js";export{e as z,c as b};'
    expect(rename(code).code).toBe(code)
  })

  it('renames what a dynamic import picks, and names the chunks one takes whole', () => {
    const { code, whole } = rename('p(()=>import("./x.js").then(e=>e.a),[1]);import("./y.js").then(e=>e.go())')
    expect(code).toBe('p(()=>import("./x.js").then(e=>e.B),[1]);import("./y.js").then(e=>e.go())')
    expect(whole).toEqual(['y.js'])
  })

  it('refuses a link it cannot rename', () => {
    expect(() => rename('import*as n from"./x.js";n.a();')).toThrow(/me\.js/)
    expect(() => rename('export{a}from"./x.js";')).toThrow(/me\.js/)
  })
})
