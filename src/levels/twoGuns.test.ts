import { describe, expect, it } from 'vitest'
import { sharedLine } from './twoGuns'

describe('twoGuns', () => {
  it('has a line for every way a ride can be shared out', () => {
    expect(sharedLine([0, 0])).toContain('not one hit')
    expect(sharedLine([12, 0])).toContain('Player 1 did all')
    expect(sharedLine([0, 3])).toContain('Player 2 did all')
    expect(sharedLine([9, 9])).toContain('Dead level')
    expect(sharedLine([20, 24])).toContain('Player 2 by 4')
  })
})
