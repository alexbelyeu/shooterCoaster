import { describe, expect, it } from 'vitest'
import { accuracyPercent, bulbRing, bulbStar, chainLine, counterWheels, dareLine, formatAccuracy, formatBestCombo, isNewRecord, nextStarLine, runAdvice, runLines, runMoment, runWrites, type AdviceRun, type RunLineInput } from './resultsStats'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { buildPrizeShelf } from './prizeShelf'

describe('accuracy', () => {
  it('is hits / shots as a whole percent', () => {
    expect(accuracyPercent(1, 3)).toBe(33)
    expect(accuracyPercent(2, 3)).toBe(67)
    expect(formatAccuracy(5, 10)).toBe('50%')
  })

  it('never NaN: no shots reads as a dash', () => {
    expect(accuracyPercent(0, 0)).toBeNull()
    expect(formatAccuracy(0, 0)).toBe('—')
    expect(formatAccuracy(3, 0)).toBe('—')
  })

  it('caps at 100% (one shot can resolve several hits in the e2e hook)', () => {
    expect(formatAccuracy(5, 1)).toBe('100%')
  })
})

describe('formatBestCombo', () => {
  it('is the multiplier sign, or a dash without a combo', () => {
    expect(formatBestCombo(14)).toBe('×14')
    expect(formatBestCombo(0)).toBe('—')
  })
})

describe('isNewRecord', () => {
  it('needs a non-zero score above the previous best', () => {
    expect(isNewRecord(100, 0)).toBe(true)
    expect(isNewRecord(100, 99)).toBe(true)
    expect(isNewRecord(100, 100)).toBe(false)
    expect(isNewRecord(0, 0)).toBe(false)
  })
})

const RUN: RunLineInput = { targetsHit: 12, totalEnemies: 86, hits: 16, shotsFired: 25, bestCombo: 3, tricks: 0, secondsLeft: 50, chainLostAt: null, bystanders: null }
const text = (run: RunLineInput) => runLines(run).map((l) => `${l.stat}=${l.text}`)

describe('a One Chain ride (#2566)', () => {
  it('says how long it lasted', () => {
    expect(chainLine(23.9)).toBe('You lasted 23 seconds before the chain dropped.')
    expect(chainLine(null)).toContain('end of the line')
    expect(text({ ...RUN, chainLostAt: 23.9 })).toHaveLength(text(RUN).length - 1)
  })
})

describe('runLines', () => {
  it("says the run in the showman's voice", () => {
    expect(text(RUN)).toEqual(['hits=12 of 86 hit', 'accuracy=64% of shots on target', 'combo=Best combo ×3', 'time=50 seconds to spare'])
  })

  it('names the last milestone the best chain was called for', () => {
    const combo = (bestCombo: number) => runLines({ ...RUN, bestCombo }).find((l) => l.stat === 'combo')?.text
    expect([24, 25, 87, 163].map(combo)).toEqual([
      'Best combo ×24',
      'Best combo ×25, the 25 call',
      'Best combo ×87, the 75 call',
      'Best combo ×163, the 150 call',
    ])
  })

  it('counts the trick shots called, and says nothing of none (#2459)', () => {
    const tricks = (n: number) => runLines({ ...RUN, tricks: n }).find((l) => l.stat === 'tricks')?.text
    expect([0, 1, 7].map(tricks)).toEqual([undefined, '1 trick shot called', '7 trick shots called'])
  })

  it('has a line for no shots, no combo, one second and none left', () => {
    const lines = text({ ...RUN, shotsFired: 0, bestCombo: 0, secondsLeft: 1 })
    expect(lines).toEqual(['hits=12 of 86 hit', 'accuracy=Not a shot fired', 'combo=No combo this time', 'time=1 second to spare'])
    expect(text({ ...RUN, secondsLeft: 0 })[3]).toBe('time=Down to the wire')
  })

  it('counts the spared before the time, only on a level with bystanders', () => {
    expect(text({ ...RUN, bystanders: { noun: 'climbers', total: 10, hit: 3 } })[3]).toBe('spared=7 of 10 climbers spared')
    expect(text({ ...RUN, bystanders: { noun: 'climbers', total: 0, hit: 0 } })).toHaveLength(4)
  })
})

describe('nextStarLine', () => {
  it('names the next star and its price, or takes a bow', () => {
    expect(nextStarLine({ stars: 2, points: 1200 })).toBe('1,200 more for the second star')
    expect(nextStarLine({ stars: 1, points: 5 })).toBe('5 more for the first star')
    expect(nextStarLine(null)).toBe('All three stars. Take a bow.')
  })

  it('names a medal only once all three stars are lit', () => {
    expect(nextStarLine({ stars: 3, points: 90 }, 'Hot Streak went begging by 1 hit')).toBe('90 more for the third star')
    expect(nextStarLine(null, 'Hot Streak went begging by 1 hit')).toBe('Hot Streak went begging by 1 hit')
  })
})

describe('runAdvice (#2969)', () => {
  const far = { stars: 2, points: 6333 }
  const top = COMBO_TIERS[TOP_TIER]
  const boss = (left: number, name = 'The Kraken', harm = 1) => ({ name, hp: [0, left], maxHp: [10, 10], harm })
  const advice = (over: Partial<AdviceRun>, next: Parameters<typeof runAdvice>[1] = far) =>
    runAdvice({ score: 502, hits: 13, shotsFired: 26, bestCombo: 6, bossLeft: null, ...over }, next)

  it('a chain broken early: how long it got, and what the top tier pays', () => {
    expect(advice({ bossLeft: boss(1) })).toEqual({
      text: `Your best chain was 6. Chain ${top.minCount} and every hit pays ${top.multiplier} times over.`,
      stats: ['hits', 'combo'],
    })
    for (const bestCombo of [0, 1]) expect(advice({ bestCombo }).text).toMatch(/^You never got a chain going\. Chain /)
  })

  it('shots missed come first: the time a chain waits for its next hit', () => {
    const line = `Land one every ${COMBO_TIERS[0].windowS} seconds and the chain builds.`
    expect(advice({ shotsFired: 130, bossLeft: boss(1) })).toEqual({ text: `Only 10% of your shots hit. ${line}`, stats: ['hits', 'accuracy'] })
    expect(advice({ hits: 0, shotsFired: 0, score: 0 }).text).toBe(`You never fired. ${line}`)
  })

  it('a boss left standing, once the aim and the chain were good', () => {
    expect(advice({ bestCombo: top.minCount, bossLeft: boss(6) }).text).toBe('The Kraken got away. Save your best aim for its weak points.')
    expect(advice({ bestCombo: top.minCount }).text).toBe(`Your best chain was ${top.minCount}. Hold it longer: past ${top.minCount} every hit pays ${top.multiplier} times over.`)
  })

  it('a boss nearly beaten takes the next star\'s place, up to a quarter of it left (#3360)', () => {
    const near = { stars: 2, points: 300 }
    expect(advice({ bossLeft: boss(5) }, near)).toEqual({ text: 'Five more hits and the Kraken was yours.', stats: ['hits', 'accuracy'] })
    expect(advice({ bossLeft: boss(5.01) }, near).text).toBe('300 more for the second star')
    expect(advice({ bossLeft: boss(2) }, null).text).toBe('Two more hits and the Kraken was yours.')
    expect(advice({ bestCombo: top.minCount, bossLeft: boss(2) }).text).toBe('Two more hits and the Kraken was yours.')
  })

  it('counts only hits it is sure of, and gives the share left when they are many or unsure', () => {
    const line = (left: readonly number[], maxHp: readonly number[], harm = 1) =>
      advice({ bossLeft: { name: 'The Giant Scorpion', hp: left, maxHp, harm } }, null).text
    expect(line([-1, 0.6, 3], [7, 7, 9])).toBe('Four more hits and the Giant Scorpion was yours.')
    expect(line([0, 0, 5], [7, 7, 9], 2)).toBe('Three more hits and the Giant Scorpion was yours.')
    expect(line([0, 0, 5], [7, 7, 9], 0.4)).toBe('The Giant Scorpion got away with just 22% left.')
    expect(line([0, 6], [20, 10])).toBe('The Giant Scorpion got away with just 20% left.')
  })

  it.each(Object.values(BOSS_SPECS).map((spec) => spec.name))('%s reads right one hit from beaten', (name) => {
    const said = name === 'Medusa' ? 'Medusa' : `the ${name.slice('The '.length)}`
    expect(advice({ bossLeft: boss(1, name) }, null).text).toBe(`One more hit and ${said} was yours.`)
  })

  it('a strong run keeps the distance, up to twice its score away', () => {
    expect(advice({ score: 5000 }).text).toBe('6,333 more for the second star')
    expect(advice({ score: 100 }, { stars: 2, points: 200 }).text).toBe('200 more for the second star')
    expect(advice({ score: 100 }, { stars: 2, points: 201 }).text).toContain('best chain')
    expect(advice({}, null).text).toBe('All three stars. Take a bow.')
  })
})

describe('counterWheels', () => {
  it('reads the value digit by digit once it stops', () => {
    expect(counterWheels(4093, 4)).toEqual([4, 0, 9, 3])
    expect(counterWheels(0, 1)).toEqual([0])
  })

  it('turns a higher wheel only while every wheel below rolls 9 to 0', () => {
    expect(counterWheels(9.5, 2)).toEqual([0.5, 9.5])
    expect(counterWheels(18.5, 2)).toEqual([1, 8.5])
    const w = counterWheels(99.25, 3)
    expect(w[0]).toBeCloseTo(0.25)
    expect(w[1]).toBeCloseTo(9.25)
    expect(w[2]).toBeCloseTo(9.25)
  })
})

describe('bulbRing', () => {
  it('runs clockwise round the rectangle from its top-left corner', () => {
    const ring = bulbRing(3, 1)
    expect(ring).toEqual([
      { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 },
      { x: 100, y: 50 },
      { x: 100, y: 100 }, { x: 50, y: 100 }, { x: 0, y: 100 },
      { x: 0, y: 50 },
    ])
  })

  it('splits the ring into three equal runs, one per star', () => {
    const runs = [0, 0, 0]
    for (let i = 0; i < 30; i++) runs[bulbStar(i, 30)]++
    expect(runs).toEqual([10, 10, 10])
  })
})

describe('runMoment', () => {
  const run = { score: 5000, stars: 0, previousBest: 0, previousStars: 0, apart: false }
  const moment = (over: Partial<typeof run>) => runMoment({ ...run, ...over })

  it('is nothing for a run that beat nothing', () => {
    expect(moment({ score: 0 })).toBeNull()
    expect(moment({ previousBest: 5000 })).toBeNull()
    expect(moment({ stars: 3, previousStars: 3, previousBest: 9000 })).toBeNull()
  })

  it('a very first run has no best to beat: only a star makes it a moment', () => {
    expect(moment({})).toBeNull()
    expect(moment({ stars: 1 })?.kind).toBe('firstStar')
    expect(moment({ stars: 3 })?.kind).toBe('firstThree')
  })

  it('a new best alone says by how much, and wins no prize', () => {
    expect(moment({ previousBest: 3800 })).toMatchObject({ kind: 'newBest', line: '1,200 over your old one' })
    expect(moment({ stars: 2, previousStars: 1, previousBest: 3800 })?.kind).toBe('newBest')
    expect(moment({ previousBest: 3800 })?.prize).toBeUndefined()
  })

  it('leads with the first three stars, then the first star, over the new best they come with', () => {
    expect(moment({ stars: 3, previousStars: 0, previousBest: 100 })?.kind).toBe('firstThree')
    expect(moment({ stars: 3, previousStars: 2, previousBest: 100 })?.kind).toBe('firstThree')
    expect(moment({ stars: 2, previousStars: 0, previousBest: 100 })?.kind).toBe('firstStar')
  })

  it('shows the prize the shelf then hangs for that star', () => {
    const hung = buildPrizeShelf([{ id: 'level1', stars: 3, medals: [] }]).hooks.map((h) => h.prize)
    expect(moment({ stars: 1 })?.prize).toBe(hung[0])
    expect(moment({ stars: 3 })?.prize).toBe(hung[2])
  })

  it('a Daily Run wins no campaign star: only its new best counts', () => {
    expect(moment({ apart: true, stars: 3 })).toBeNull()
    expect(moment({ apart: true, stars: 3, previousBest: 100 })?.kind).toBe('newBest')
  })

  it("keeps the world's big major close for the first three stars", () => {
    expect(moment({ stars: 3 })?.cue).toBe('bossDefeat')
    expect(moment({ stars: 1 })?.cue).toBe('pickup')
    expect(moment({ previousBest: 1 })?.cue).toBe('pickup')
  })
})

describe('dareLine (#2559)', () => {
  const line = (score: number) => dareLine(score, 12_450)
  it('says beaten, or by how much not', () => {
    expect(line(13_690)).toBe('Dare won! You beat 12,450 by 1,240.')
    expect(line(12_130)).toBe('12,450 still stands. You were 320 short.')
    expect(line(12_450)).toBe('A dead heat at 12,450. One more duck would do it.')
  })
})

describe('runWrites', () => {
  it("writes a dare's guest ride nowhere, and a dare on an open world as any campaign run (#2559)", () => {
    expect(runWrites({ mode: 'campaign', beat: 900, guest: true }, true)).toEqual({ ghost: false, board: false, world: false })
    expect(runWrites({ mode: 'campaign', beat: 900, guest: false }, true)).toEqual({ ghost: true, board: true, world: true })
  })
  const rule = { id: 'spread', line: 'x' } as const
  it('writes a ride under a called house rule to no ghost, local board or world board (#2516)', () => {
    expect(runWrites({ mode: 'campaign', rule }, true)).toEqual({ ghost: false, board: false, world: false })
  })
  it('writes a campaign run to both boards and a new best to the ghost, a daily to the world board alone', () => {
    expect(runWrites({ mode: 'campaign' }, true)).toEqual({ ghost: true, board: true, world: true })
    expect(runWrites({ mode: 'campaign' }, false)).toEqual({ ghost: false, board: true, world: true })
    expect(runWrites({ mode: 'daily', dateKey: '2027-01-01', rule }, true)).toEqual({ ghost: false, board: false, world: true })
  })
})
