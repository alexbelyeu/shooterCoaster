import { describe, expect, it } from 'vitest'
import { withLeaving } from './Presence'

const list = (keys: string) => [...keys].map((key) => ({ key }))
const drawn = (wanted: string, before: string, wait = false) => withLeaving(list(wanted), list(before), wait).map((c) => c.key).join('')

describe('withLeaving', () => {
  it('holds a leaving child in its place', () => {
    expect(drawn('ac', 'abc')).toBe('abc')
    expect(drawn('', 'a')).toBe('a')
    expect(drawn('bcd', 'abc')).toBe('abcd')
  })

  it('draws the wanted ones alone when nothing leaves, a returning child included', () => {
    expect(drawn('ab', 'a')).toBe('ab')
    expect(drawn('a', 'a', true)).toBe('a')
  })

  it('with wait, the next child enters only once the last has left', () => {
    expect(drawn('b', 'a', true)).toBe('a')
    expect(drawn('b', '', true)).toBe('b')
  })
})
