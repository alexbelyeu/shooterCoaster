import { describe, expect, it } from 'vitest'
import { compile } from './score'
import { barLineAtOrAfter, sectionSong } from './sections'
import { MIN_SPEED, STOP_CURVES } from './windDown'
import { lintRanges } from './lint'
import { ScoreScheduler } from './scheduler'

// 120 BPM, 4 beats: 2 s bars, a sixteenth every 0.125 s. A 1-bar sting of sixteenths over a kick on every beat.
const score = (stop: string) => compile(`tempo 120
voice kick kick
voice lead saw
pattern A
kick | x... x... x... x... |
lead | C4-------------- . |
pattern S
kick | x... x... x... x... |
lead | C5 D5 E5 F5 G5 A5 B5 C6 C5 D5 E5 F5 G5 A5 B5 C6 |
loop A
boss A
sting S ${stop}`)

const plain = score('')
const lead = (tl: typeof plain.sting) => tl.events.filter((e) => e.m)

describe('tapestop= / windown= endings (#1532)', () => {
  it('compiles with no errors and leaves the sting its bar length, so the loop comes back on the bar line', () => {
    for (const stop of ['tapestop=2', 'windown=4']) {
      const song = score(stop)
      expect(song.errors).toEqual([])
      expect(song.sting.dur).toBeCloseTo(2, 9)
      expect(barLineAtOrAfter(sectionSong(song, 'sting')!, 2.01)).toBeCloseTo(4, 9)
      expect(lintRanges(song)).toEqual([])
    }
  })

  it('leaves the notes before the window untouched', () => {
    const song = score('tapestop=2')
    const before = (tl: typeof plain.sting) => tl.events.filter((e) => e.t < 1 - 1e-9)
    expect(before(song.sting)).toEqual(before(plain.sting))
  })

  it('stretches the spacing and lowers the pitch through the window, dropping what the stopped tape never reaches', () => {
    for (const [stop, kind] of [['tapestop=2', 'tapestop'], ['windown=2', 'windown']] as const) {
      const notes = lead(score(stop).sting).filter((e) => e.w)
      const curve = STOP_CURVES[kind]
      // 8 sixteenths in the 1 s window; the tape plays `played(1)` of it, and nothing under MIN_SPEED
      expect(notes.length).toBeLessThanOrEqual(Math.ceil(8 * curve.played(1)))
      expect(notes.length).toBeGreaterThan(2)
      for (let i = 1; i < notes.length; i++) {
        expect(notes[i].t - notes[i - 1].t).toBeGreaterThan(0.125)
        expect(notes[i].w![0]).toBeLessThan(notes[i - 1].w![0])
      }
      for (const e of notes) {
        expect(e.t + e.d).toBeLessThanOrEqual(2 + 1e-9)
        expect(e.w![0]).toBeGreaterThanOrEqual(MIN_SPEED)
        expect(e.w![1]).toBeLessThanOrEqual(e.w![0])
      }
    }
  })

  it('stops a tape dead and winds a music box down to half speed', () => {
    expect(STOP_CURVES.tapestop.speed(1)).toBe(0)
    expect(STOP_CURVES.windown.speed(1)).toBe(0.5)
    const notes = lead(score('windown=2').sting)
    const last = notes[notes.length - 1]
    expect(last.w![1]).toBeGreaterThan(0.5 - 1e-9)
  })

  it('keeps the drums in time under a wind-down', () => {
    const drums = (tl: typeof plain.sting) => tl.events.filter((e) => !e.m)
    expect(drums(score('windown=4').sting)).toEqual(drums(plain.sting))
  })

  it('plays every drum hit a wind-down keeps in time, though stretched notes now land between them', () => {
    // QA's repro on #1589: a G5 late in the window moves past the next beat's heartbeat
    const song = compile(`tempo 60
steps 2
voice kick kick
voice lead saw
pattern A
kick | x.x.x.x. |
pattern S
kick | x.x.x.x. | x.x.x.x. |
lead | . . . . . . . . | . . . . . G5 . . |
loop A
boss A
sting S windown=8`)
    expect(song.errors).toEqual([])
    const { sting } = song
    expect(sting.events.every((e, i) => i === 0 || e.t >= sting.events[i - 1].t)).toBe(true)
    const played: number[] = []
    const s = new ScoreScheduler(sectionSong(song, 'sting')!, (ev, t) => {
      if (!ev.m) played.push(t - 1)
    })
    s.start(1)
    for (let now = 0; now < 1 + sting.dur - 0.5; now += 0.025) s.tick(now)
    expect(played.filter((t) => t < sting.dur - 1e-9)).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((t) => expect.closeTo(t, 9)))
  })

  it('fades the drums with the tape instead of bending them', () => {
    const kicks = score('tapestop=4').sting.events.filter((e) => !e.m)
    expect(kicks[0].vel).toBe(plain.sting.events.find((e) => !e.m)!.vel)
    expect(kicks[kicks.length - 1].vel).toBeLessThan(kicks[0].vel)
    expect(kicks.every((e) => e.w === undefined)).toBe(true)
  })

  it('works on the play line too, and not on a looped line', () => {
    expect(compile('steps 1\nvoice lead saw\npattern A\nlead | C4 D4 E4 F4 |\nplay A tapestop=1\nloop A').errors).toEqual([])
    expect(compile('steps 1\nvoice lead saw\npattern A\nlead | C4 D4 E4 F4 |\nloop A windown=2').errors.map((e) => e.msg)).toEqual([
      `"windown" only works on the play and sting lines: a looped section can't stop.`,
    ])
  })
})
