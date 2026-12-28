import { expect, it, vi } from 'vitest'
import { BARKER_CALL_UP, FRENZY_CALL, MILESTONE_CALL, SHOWSTOPPER_CALL, WAVE_CARD_CALL, WAVE_LINE_CALL, callRefused } from './callStage'

// persist reads `window.localStorage` when the store is created.
vi.hoisted(() => {
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  ;(globalThis as { window?: unknown }).window = { localStorage: storage, location: { search: '' } }
})

const ALL = [SHOWSTOPPER_CALL, FRENZY_CALL, WAVE_CARD_CALL, WAVE_LINE_CALL, MILESTONE_CALL, BARKER_CALL_UP]
const shown = (up: number) => ALL.filter((call) => up & call && !callRefused(call, up))

it("shows a first ride at most two calls at once, the Showstopper's line alone, whatever is up (#2966)", () => {
  for (let up = 0; up < 2 ** ALL.length; up++) {
    if (up & SHOWSTOPPER_CALL) expect(shown(up)).toEqual([SHOWSTOPPER_CALL])
    else expect(shown(up)).toHaveLength(Math.min(2, ALL.filter((call) => up & call).length))
  }
})

it('keeps the Frenzy card and the wave card over the smaller calls', () => {
  expect(shown(FRENZY_CALL | WAVE_CARD_CALL | WAVE_LINE_CALL | MILESTONE_CALL | BARKER_CALL_UP)).toEqual([FRENZY_CALL, WAVE_CARD_CALL])
})
