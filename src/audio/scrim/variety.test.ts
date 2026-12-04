import { describe, expect, it } from 'vitest'
import { compile } from './score'
import { BINS_PER_BEAT, TWIN_DISTANCE, WEIGHTS, compare, fingerprint, pairs } from './variety'

/** A one-pattern score: a lead, chords, a bass and a rock kit, its snare line given. */
const tiny = ({ tempo = 150, beats = 4, steps = 2, snare = '..x. ..x.', lead = 'flute' } = {}) => {
  const bar = (s: string) => `| ${s} | ${s} |`
  const kick = beats === 3 ? 'x... ..' : 'x... x...'
  const hat = beats === 3 ? '.x.x .x' : '.x.x .x.x'
  const melody = beats === 3 ? 'C5 E5 G5' : 'C5 E5 G5 E5'
  return compile(`tempo ${tempo}\nbeats ${beats}\nsteps ${steps}
voice lead ${lead}
voice pad  strings
voice bass tuba
voice top  xylophone layer=lead
voice kick kick layer=drums
voice snare snare layer=drums
voice hat hat909 layer=drums
pattern A
lead  ${bar(melody)}
pad   ${bar('[C]---')}
bass  ${bar(beats === 3 ? 'C2 G2 G2' : 'C2 G2 C2 G2')}
top   ${bar(beats === 3 ? 'C7 E7 G7' : 'C7 E7 G7 E7')}
kick  ${bar(kick)}
snare ${bar(beats === 3 ? '..x. ..' : snare)}
hat   ${bar(hat)}
loop A`)
}

describe('score fingerprint', () => {
  it('reads tempo, meter, the base layer lead and the bass line', () => {
    const fp = fingerprint(tiny())
    expect(fp).toMatchObject({ tempo: 150, halfTime: false, meter: '4/duple', swing: 0, lead: 'flute', bassDensity: 1, form: 'a2', boss: [] })
    // the xylophone plays higher, but in the lead layer: the tune is the base layer's
    expect(fp.kit).toEqual(['hat', 'kick', 'snare'])
    expect(fp.grid.snare[1 * BINS_PER_BEAT]).toBe(1)
    expect(fp.grid.snare[3 * BINS_PER_BEAT]).toBe(1)
  })

  it('reads half-time from a snare on beat 3, and halves the tempo', () => {
    const fp = fingerprint(tiny({ tempo: 160, snare: '.... x...' }))
    expect(fp).toMatchObject({ tempo: 80, halfTime: true })
    expect(fingerprint(tiny({ tempo: 160 })).tempo).toBe(160)
  })

  it('tells duple from triplet beats and a 3/4 bar from a 4/4 one', () => {
    expect(fingerprint(tiny({ steps: 4, snare: '....x... ....x...' })).meter).toBe('4/duple')
    expect(fingerprint(tiny({ steps: 3, snare: '...x.. ...x..' })).meter).toBe('4/triplet')
    expect(fingerprint(tiny({ beats: 3 })).meter).toBe('3/duple')
  })

  it('reads the swing off the events', () => {
    const swung = compile(`steps 2\nswing 0.25\nvoice hat hat\npattern A\nhat | xxxx xxxx |\nloop A`)
    expect(fingerprint(swung).swing).toBe(0.25)
  })
})

describe('score distance', () => {
  it('a copy is distance 0 and says everything it shares', () => {
    const fp = fingerprint(tiny())
    const { distance, reasons } = compare(fp, fingerprint(tiny()))
    expect(distance).toBe(0)
    expect(reasons).toEqual(['same lead instrument (flute)', 'tempo within 0 BPM (150 / 150)', 'same meter (4/duple)',
      'same kick-snare grid', 'same kit', 'bass as busy', 'same form'])
  })

  it('same tempo, different meter: the meter and the bar grid are gone', () => {
    const c = compare(fingerprint(tiny()), fingerprint(tiny({ beats: 3 })))
    expect(c.similarity).toMatchObject({ tempo: 1, meter: 0, grid: 0, lead: 1 })
    expect(c.reasons).not.toContain('same meter (4/duple)')
    // a meter change alone clears the twin line, whatever else is the same
    expect(c.distance).toBeGreaterThanOrEqual(WEIGHTS.meter + WEIGHTS.grid)
    expect(c.distance).toBeGreaterThan(TWIN_DISTANCE)
  })

  it('names the components: another lead 4 BPM away keeps the meter and grid', () => {
    const c = compare(fingerprint(tiny()), fingerprint(tiny({ tempo: 154, lead: 'oboe' })))
    expect(c.similarity.lead).toBe(0)
    expect(c.similarity.tempo).toBeCloseTo(1 - 4 / 12)
    expect(c.reasons).toEqual(['tempo within 4 BPM (150 / 154)', 'same meter (4/duple)', 'same kick-snare grid', 'same kit', 'bass as busy', 'same form'])
    expect(c.distance).toBeCloseTo(WEIGHTS.lead + WEIGHTS.tempo * (4 / 12))
  })

  it('pairs skip options for one slot, closest first', () => {
    const a = fingerprint(tiny())
    const b = fingerprint(tiny({ beats: 3 }))
    const out = pairs({ level1: a, 'level1.alt': a, level2: b })
    expect(out.map((p) => `${p.a}|${p.b}`)).toEqual(['level1.alt|level2', 'level1|level2'])
  })
})
