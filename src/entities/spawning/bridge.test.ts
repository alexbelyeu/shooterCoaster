import { describe, expect, it } from 'vitest'
import { createRng } from '@/utils/rng'
import { bridgeSlots } from './bridge'

describe('a bridge wave (#1417)', () => {
  it('spreads a pack along the span, on alternate sides, clear of the near end', () => {
    const slots = bridgeSlots(6, createRng(7))
    expect(slots.every((s) => s.u >= 0.3 && s.u <= 0.95 && Math.abs(s.v) <= 0.45)).toBe(true)
    for (let i = 1; i < slots.length; i++) {
      expect(slots[i].u - slots[i - 1].u).toBeGreaterThan(0.03)
      expect(Math.sign(slots[i].v)).toBe(-Math.sign(slots[i - 1].v))
    }
  })

})
