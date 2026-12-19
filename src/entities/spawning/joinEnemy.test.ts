import { describe, expect, it } from 'vitest'
import { unjoinedIds } from './joinEnemy'

describe('unjoinedIds', () => {
  it('counts a split once when it is sent twice (StrictMode mount effect, #1955)', () => {
    const joined = new Map<string, string>()
    const first = unjoinedIds(joined, ['toucan-1-clutch'])
    for (const id of first) joined.set(id, 'templeSpider')
    expect(first).toEqual(['toucan-1-clutch'])
    expect(unjoinedIds(joined, ['toucan-1-clutch'])).toEqual([])
  })

  it('keeps the ids not yet counted', () => {
    const joined = new Map([['a', 1]])
    expect(unjoinedIds(joined, ['a', 'b', 'c'])).toEqual(['b', 'c'])
  })
})
