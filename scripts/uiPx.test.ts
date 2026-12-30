import { describe, expect, it } from 'vitest'
import { scalePx } from './uiPx.mjs'

describe('scalePx', () => {
  it('scales every length, signed or fractional', () => {
    expect(scalePx('-1.5px 14px 0 red')).toBe('calc(var(--u)*-1.5) calc(var(--u)*14) 0 red')
    expect(scalePx('max(14px, env(safe-area-inset-top))')).toBe('max(calc(var(--u)*14), env(safe-area-inset-top))')
  })

  it('leaves zero, PX, pictures and names alone', () => {
    for (const value of ['0px', '32PX 32PX', `url("data:image/svg+xml,%3Csvg width='8px'%3E") center`, 'var(--gap-4px)', '1.5rem'])
      expect(scalePx(value)).toBe(value)
  })
})
