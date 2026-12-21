import { describe, expect, it } from 'vitest'
import { minify } from 'terser'
import { parseAst } from 'rollup/parseAst'
import { linkNames } from './linkNames.mjs'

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
