import { expect, it, vi } from 'vitest'
import { callsShown, type HudCall } from './callStage'

// persist reads `window.localStorage` when the store is created.
vi.hoisted(() => {
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  ;(globalThis as { window?: unknown }).window = { localStorage: storage, location: { search: '' } }
})

const ALL: HudCall[] = ['showstopper', 'frenzy', 'waveCard', 'waveLine', 'milestone', 'barker']
const everySet = Array.from({ length: 2 ** ALL.length }, (_, bits) => ALL.filter((_, i) => bits & (1 << i)))

it("shows a first ride at most two calls at once, the Showstopper's line alone, whatever is up (#2966)", () => {
  for (const up of everySet) {
    const shown = callsShown(up)
    if (up.includes('showstopper')) expect(shown).toEqual(['showstopper'])
    else {
      expect(shown).toHaveLength(Math.min(2, up.length))
      expect(up).toEqual(expect.arrayContaining([...shown]))
    }
  }
})

it('keeps the wave card and the Frenzy card over the smaller calls', () => {
  expect(callsShown(['barker', 'milestone', 'waveLine', 'waveCard', 'frenzy'])).toEqual(['frenzy', 'waveCard'])
})
