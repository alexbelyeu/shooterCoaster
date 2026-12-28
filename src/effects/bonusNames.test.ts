import { beforeEach, describe, expect, it } from 'vitest'
import { medalsWon } from '@/levels/medals'
import { BLIND } from '@/levels/scoring'
import { medalRun, useGameStore } from '@/store/useGameStore'
import { nameOnce } from './bonusNames'
import { killPopup } from './killPopup'

const at = { screenX: 100, screenY: 100, multiplier: 5 }
const store = () => useGameStore.getState()
const blind = { ...at, score: 125, label: BLIND.label }
const shatter = { ...at, score: 25, call: 'Shatter!' }

describe('nameOnce', () => {
  beforeEach(() => store().startRun('level7'))

  it('names a small bonus the first time in a run, then shows its points alone', () => {
    const { runId } = store()
    expect(nameOnce(blind, runId)).toEqual(blind)
    expect(nameOnce(shatter, runId)).toEqual(shatter)
    expect(nameOnce(blind, runId)).toEqual({ ...at, score: 125 })
    expect(nameOnce(shatter, runId)).toEqual({ ...at, score: 25 })
  })

  it('starts fresh on a restart, the next level and each stage of the Grand Tour', () => {
    const named = () => [nameOnce(blind, store().runId), nameOnce(blind, store().runId)].map((p) => p.label)
    const fresh = [BLIND.label, undefined]
    expect(named()).toEqual(fresh)
    store().restartRun('results')
    expect(named()).toEqual(fresh)
    store().startRun('level8')
    expect(named()).toEqual(fresh)
    store().startMode('grandTour', 'title')
    expect(named()).toEqual(fresh)
    store().endRun(90)
    expect(store().runMode).toMatchObject({ mode: 'grandTour', stage: 1 })
    expect(named()).toEqual(fresh)
  })

  it('leaves every "Blind!" to the Lights Out medal, named or not', () => {
    const popups = Array.from({ length: 8 }, () => nameOnce({ ...at, ...killPopup({ multiplier: 5, score: 125, label: BLIND.label }) }, store().runId))
    expect(popups.map((p) => p.label)).toEqual([BLIND.label, ...Array(7).fill(undefined)])
    expect(popups.every((p) => p.score === 125)).toBe(true)
    expect(medalsWon('level7', medalRun(store()))).toContain('gridlock')
  })

  it('always reads trick calls, prizes, boss signs, penalties and words without points', () => {
    const { runId } = store()
    for (const popup of [
      { ...at, score: 50, call: 'Lamp Out!', trick: 10 },
      { ...at, score: 500, label: 'Uncorked!', big: 'prize' as const },
      { ...at, score: 500, label: 'The Yeti', big: 'boss' as const },
      { ...at, score: -50, label: "Don't shoot!" },
      { ...at, score: 0, label: 'Whipper!' },
    ]) {
      nameOnce(popup, runId)
      expect(nameOnce(popup, runId)).toBe(popup)
    }
  })
})
