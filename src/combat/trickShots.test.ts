import { describe, expect, it } from 'vitest'
import { LAST_CHANCE_S, LONG_SHOT_DEPTH, SAME_TRICK_GAP_S, TRICKS, TRICK_GAP_S, trickFor, type TrickView } from './trickShots'

/** A near target on no way out of the view: no trick. */
const PLAIN: TrickView = { depth: 300, leavesIn: Infinity }
const FAR: TrickView = { ...PLAIN, depth: LONG_SHOT_DEPTH }
const LEAVING: TrickView = { ...PLAIN, leavesIn: LAST_CHANCE_S }

let pull = 0
let now = 0
/** The call for a kill by a pull of its own, long after the last one. */
const call = (view: TrickView) => trickFor(view, ++pull, (now += 60))

describe('trickFor', () => {
  it('names no plain kill', () => {
    expect(call(PLAIN)).toBeNull()
  })

  it('calls a Long Shot far off', () => {
    expect(call(FAR)).toBe('Long Shot!')
    expect(call({ ...FAR, depth: LONG_SHOT_DEPTH - 1 })).toBeNull()
  })

  it('calls a Last Chance on its way out, never one going slowly', () => {
    expect(call(LEAVING)).toBe('Last Chance!')
    expect(call({ ...LEAVING, leavesIn: LAST_CHANCE_S + 0.01 })).toBeNull()
  })

  it("calls Two for One on a pull's second kill, whatever the view, and not on its third", () => {
    expect(call(PLAIN)).toBeNull()
    expect(trickFor(PLAIN, pull, now)).toBe('Two for One!')
    expect(trickFor(PLAIN, pull, now + 0.1)).toBeNull()
  })

  it('pays one trick a kill, the last chance before the long shot', () => {
    expect(call({ ...FAR, leavesIn: LEAVING.leavesIn })).toBe('Last Chance!')
  })

  it('never names a kill nobody aimed: a blast, a burst or a set piece', () => {
    expect(trickFor(FAR, null, (now += 60))).toBeNull()
    expect(trickFor(LEAVING, null, now)).toBeNull()
  })

  it('leaves a gap between two calls of over a second, and starts over with the clock on a new run', () => {
    expect(TRICK_GAP_S).toBeGreaterThan(1)
    expect(call(FAR)).toBe('Long Shot!')
    expect(trickFor(FAR, ++pull, now + SAME_TRICK_GAP_S - 0.01)).toBeNull()
    expect(trickFor(FAR, ++pull, now + SAME_TRICK_GAP_S)).toBe('Long Shot!')
    now = 0
    expect(trickFor(FAR, ++pull, now)).toBe('Long Shot!')
  })

  it('calls another trick sooner than the same one again', () => {
    expect(call(FAR)).toBe('Long Shot!')
    expect(trickFor(LEAVING, ++pull, now + TRICK_GAP_S - 0.01)).toBeNull()
    expect(trickFor(FAR, ++pull, now + TRICK_GAP_S)).toBeNull()
    expect(trickFor(LEAVING, ++pull, now + TRICK_GAP_S)).toBe('Last Chance!')
  })

  it('has calls of three words at most', () => {
    for (const label of Object.values(TRICKS)) expect(label.split(' ').length).toBeLessThanOrEqual(3)
  })
})
