import { describe, expect, it } from 'vitest'
import { LAST_CHANCE_S, LONG_SHOT_DEPTH, SAME_TRICK_GAP_S, TRICKS, TRICK_GAP_S, WORLD_TRICK_GAP_S, resetTricks, trickFor, type TrickKill, type WorldTrick } from './trickShots'

/** A near target on no way out of the view: no trick. */
const PLAIN: TrickKill = { type: 'shark', at: { x: 0, y: 0, z: 0 }, colour: 0, trait: 0, freezes: false, depth: 300, leavesIn: Infinity }
const FAR: TrickKill = { ...PLAIN, depth: LONG_SHOT_DEPTH }
const LEAVING: TrickKill = { ...PLAIN, leavesIn: LAST_CHANCE_S }

let pull = 0
let now = 0
/** The call for a kill by a pull of its own, long after the last one. */
const call = (view: TrickKill) => trickFor(view, ++pull, (now += 60))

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

  it('leaves a gap between two calls of over a second, and starts over on a new run', () => {
    expect(TRICK_GAP_S).toBeGreaterThan(1)
    expect(call(FAR)).toBe('Long Shot!')
    expect(trickFor(FAR, ++pull, now + SAME_TRICK_GAP_S - 0.01)).toBeNull()
    expect(trickFor(FAR, ++pull, now + SAME_TRICK_GAP_S)).toBe('Long Shot!')
    resetTricks()
    expect(trickFor(FAR, ++pull, now + SAME_TRICK_GAP_S)).toBe('Long Shot!')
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

describe("a world's own trick", () => {
  const world: WorldTrick = { call: 'Mid-Leap!', earned: (kill) => kill.trait > 0 }
  const OWN: TrickKill = { ...PLAIN, trait: 1 }
  /** Calls for kills at these seconds of a new run. */
  const run = (kills: readonly (readonly [number, TrickKill])[]) => {
    resetTricks()
    return kills.map(([at, kill]) => trickFor(kill, ++pull, at, world))
  }

  it('is called before a shared one', () => {
    expect(run([[1, { ...FAR, trait: 1 }]])).toEqual(['Mid-Leap!'])
  })

  it('takes the place of the next shared one when none was due', () => {
    expect(run([[1, OWN], [6, FAR], [7, FAR], [11, FAR]])).toEqual(['Mid-Leap!', null, null, null])
    expect(run([[1, OWN], [6, FAR], [12, FAR]])).toEqual(['Mid-Leap!', null, 'Long Shot!'])
  })

  it('owes none when it took one that was due', () => {
    expect(run([[1, { ...FAR, trait: 1 }], [6, FAR]])).toEqual(['Mid-Leap!', 'Long Shot!'])
  })

  it('owes a new run nothing, however late its first kill', () => {
    expect(run([[1, OWN]])).toEqual(['Mid-Leap!'])
    resetTricks()
    expect(trickFor(FAR, ++pull, 6, world)).toBe('Long Shot!')
  })

  it("resets the world's own memory with the run", () => {
    let resets = 0
    trickFor(PLAIN, ++pull, 0, { ...world, reset: () => resets++ })
    resetTricks()
    expect(resets).toBe(1)
  })

  it('keeps the gap from any call, and a longer one from itself', () => {
    expect(run([[1, FAR], [1 + TRICK_GAP_S - 0.1, OWN], [1 + TRICK_GAP_S, OWN]])).toEqual(['Long Shot!', null, 'Mid-Leap!'])
    expect(run([[1, OWN], [1 + WORLD_TRICK_GAP_S - 0.1, OWN], [1 + WORLD_TRICK_GAP_S, OWN]])).toEqual(['Mid-Leap!', null, 'Mid-Leap!'])
  })

  it('judges a kill with a name of its own, and calls nothing on it', () => {
    let asked = 0
    const counting: WorldTrick = { call: 'Mid-Leap!', earned: () => ++asked > 0 }
    expect(trickFor(OWN, ++pull, (now += 60), counting, true)).toBeNull()
    expect(asked).toBe(1)
  })

  it('is no trick when nobody aimed it', () => {
    expect(trickFor(OWN, null, (now += 60), world)).toBeNull()
  })
})
