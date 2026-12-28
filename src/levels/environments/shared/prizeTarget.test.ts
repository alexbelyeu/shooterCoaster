import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { eventBus } from '@/core/EventBus'
import { DEATH_STYLES } from '@/effects/deathStyles'
import { prizeTarget } from './prizeTarget'

const killed = vi.fn()
beforeEach(() => eventBus.on('enemy:killed', killed))
afterEach(() => {
  eventBus.off('enemy:killed', killed)
  killed.mockReset()
})

it("pops a plain kill's points unless its caller asks for the big popup (#2914)", () => {
  prizeTarget('a', 1, 15, DEATH_STYLES.balloon, () => null).onHit()
  prizeTarget('b', 1, 30, DEATH_STYLES.balloon, () => null, { big: true }).onHit()
  expect(killed.mock.calls[0][0]).not.toHaveProperty('big')
  expect(killed.mock.calls[1][0]).toMatchObject({ big: true })
})
