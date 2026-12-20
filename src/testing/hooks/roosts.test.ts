import { describe, expect, it } from 'vitest'
import { ROOST } from '@/entities/enemies/batRoost'
import { ROOST_STARTLE, ROOST_UNFOLD } from './roosts'

describe('the roost hook restates ROOST', () => {
  it('keeps the numbers it cannot import', () => {
    expect(ROOST_UNFOLD).toBe(ROOST.unfold)
    expect(ROOST_STARTLE).toBe(ROOST.startle)
  })
})
