import { describe, expect, it } from 'vitest'
import { compile } from './score'
import { barLineAtOrAfter, sectionSong } from './sections'
import { lintLayers, lintRanges } from './lint'

// 120 BPM, 4 beats: 2 s bars. A 1-bar intro, a 2-bar loop, a 1-bar boss section, a 1-bar sting.
const song = compile(`tempo 120
voice kick kick
voice lead flute
pattern intro
kick | x... x... x... x... |
pattern A
kick | x... x... x... x... | % |
pattern X
lead | C5--------------- |
pattern S
lead | G5--------------- |
play intro
loop A
boss X
sting S`)

describe('score sections (#598)', () => {
  it('compiles the boss and sting lines into their own timelines', () => {
    expect(song.errors).toEqual([])
    expect(song.boss.dur).toBeCloseTo(2)
    expect(song.sting.dur).toBeCloseTo(2)
    expect(song.loop.dur).toBeCloseTo(4)
  })

  it('plays boss as its own loop, the sting once before the loop, and main straight back to the loop', () => {
    expect(sectionSong(song, 'boss')).toMatchObject({ intro: { dur: 0 }, loop: song.boss })
    expect(sectionSong(song, 'sting')).toMatchObject({ intro: song.sting, loop: song.loop })
    expect(sectionSong(song, 'main')).toMatchObject({ intro: { dur: 0 }, loop: song.loop })
  })

  it('has no sections for a score without a boss line', () => {
    expect(sectionSong(compile('pattern A\nlead | C4--------------- |\nloop A'), 'boss')).toBeNull()
  })

  it('finds the next bar line through the intro and every pass of the loop', () => {
    expect(barLineAtOrAfter(song, 0)).toBe(0)
    expect(barLineAtOrAfter(song, 0.3)).toBeCloseTo(2)
    expect(barLineAtOrAfter(song, 2)).toBeCloseTo(2)
    expect(barLineAtOrAfter(song, 2.1)).toBeCloseTo(4)
    expect(barLineAtOrAfter(song, 5.9)).toBeCloseTo(6)
    expect(barLineAtOrAfter(song, 13.2)).toBeCloseTo(14)
  })
})

// The world table's odd meters (#1430, #1435): level4 waltzes in 3/4, level10 limps in 7/8. Nothing assumes four beats.
describe.each([
  { meter: '3/4', beats: 3, bar: 1.5, kick: 'x.x.x.', lead: 'C5-----', sting: 'G5-----' },
  { meter: '7/8', beats: 7, bar: 3.5, kick: 'x...x.x...x.x.', lead: 'C5-------------', sting: 'G5-------------' },
])('score sections in $meter', ({ beats, bar, kick, lead, sting }) => {
  const odd = compile(`tempo 120
beats ${beats}
steps 2
voice kick kick layer=drums
voice lead flute
pattern A
kick | ${kick} | % |
lead | ${lead} | % |
pattern X
kick | ${kick} |
lead | ${lead} |
pattern S
lead | ${sting} | % |
loop A
boss X
sting S`)

  it('compiles the loop, boss and sting on its own bar length', () => {
    expect(odd.errors).toEqual([])
    expect(odd.loop.sections[0].barDur).toBeCloseTo(bar)
    expect(odd.loop.dur).toBeCloseTo(2 * bar)
    expect(odd.boss.dur).toBeCloseTo(bar)
    expect(odd.sting.dur).toBeCloseTo(2 * bar)
  })

  it('moves between sections on its bar lines', () => {
    expect(barLineAtOrAfter(odd, 0.1)).toBeCloseTo(bar)
    expect(barLineAtOrAfter(odd, bar * 5 + 0.1)).toBeCloseTo(bar * 6)
    expect(barLineAtOrAfter(sectionSong(odd, 'sting')!, bar * 2 + 0.1)).toBeCloseTo(bar * 3)
  })

  it('passes the range and layer lints', () => {
    expect(lintRanges(odd)).toEqual([])
    expect(lintLayers(odd)).toEqual([])
  })
})
