import { describe, expect, it } from 'vitest'
import { ARTICULATION, compile, noteToMidi, type CompiledSong, type Timeline } from './score'
import HTML from '../../../docs/audio/reference/scrimshaw-jukebox.html?raw'

/** The original `ScrimScore` IIFE, run as CommonJS (it exports through `module.exports` when it can). */
function originalScrimScore(): { compile: (text: string) => CompiledSong } {
  const start = HTML.indexOf('/* Scrimshaw score format: parser + compiler')
  const end = HTML.indexOf('</script>', start)
  const mod = { exports: {} as { compile: (text: string) => CompiledSong } }
  new Function('module', HTML.slice(start, end))(mod)
  return mod.exports
}

const original = originalScrimScore()

/** The page's six demo scores (`const TRACKS = [...]`, one JSON line). */
function vendoredTracks(html: string): { file: string; text: string }[] {
  const m = /^const TRACKS = (\[.*\]);$/m.exec(html)
  if (!m) throw new Error('TRACKS not found in the vendored page')
  return JSON.parse(m[1])
}

function expectSameTimeline(port: Timeline, orig: Timeline) {
  expect(port.dur).toBeCloseTo(orig.dur, 9)
  expect(port.sections).toEqual(orig.sections)
  expect(port.events.length).toBe(orig.events.length)
  port.events.forEach((e, i) => {
    const o = orig.events[i]
    expect(Math.abs(e.t - o.t)).toBeLessThan(1e-9)
    expect(Math.abs(e.d - o.d)).toBeLessThan(1e-9)
    expect({ v: e.v, vel: e.vel, s: e.s, m: e.m, g: e.g }).toEqual({ v: o.v, vel: o.vel, s: o.s, m: o.m, g: o.g })
  })
}

describe('score parity with the original Scrimshaw compiler', () => {
  const tracks = vendoredTracks(HTML)

  it('finds all six vendored scores', () => {
    expect(tracks.map((t) => t.file)).toHaveLength(6)
  })

  for (const track of tracks) {
    it(`compiles ${track.file} to the same intro and loop timelines`, () => {
      const port = compile(track.text)
      const orig = original.compile(track.text)
      expect(port.errors).toEqual([])
      expect(orig.errors).toEqual([])
      expect(port.voices).toEqual(orig.voices)
      expect(port.intro.events.length + port.loop.events.length).toBeGreaterThan(100)
      expectSameTimeline(port.intro, orig.intro)
      expectSameTimeline(port.loop, orig.loop)
      // The port drops what nothing in the game reads: the credits, the prose and the pattern count (#2050)
      const unread = { composer: undefined, about: undefined, patternCount: undefined }
      expect({ ...port, intro: null, loop: null, boss: undefined, sting: undefined }).toEqual({ ...orig, intro: null, loop: null, ...unread })
    })
  }

  const head = 'tempo 120\nvoice lead flute\nvoice kick kick\nvoice pad strings\n'
  const broken: [string, string][] = [
    ['short melodic bar', 'pattern A\nlead | C4 D4 E4 | C4--------------- |\nloop A'],
    ['long melodic bar', 'pattern A\nlead | C4------- D4------- E4 |\nloop A'],
    ['short drum bar', 'pattern A\nkick | x... x... x... |\nloop A'],
    ['bad drum character', 'pattern A\nkick | x..z x... x... x... |\nloop A'],
    ['unknown chord', 'pattern A\npad | [Cfoo]--------------- |\nloop A'],
    ['unreadable token', 'pattern A\nlead | H4--------------- |\nloop A'],
    ['% first', 'pattern A\nlead | % |\nloop A'],
    ['= without a note', 'pattern A\nlead | .--------------- | = |\nloop A'],
    ['% not alone', 'pattern A\nlead | C4 % .-------------- |\nloop A'],
    ['empty bar', 'pattern A\nlead | C4--------------- | | C4--------------- |\nloop A'],
    ['undeclared voice', 'pattern A\nbass | C2--------------- |\nloop A'],
    ['missing pattern', 'pattern A\nlead | C4--------------- |\nloop A B'],
    ['from a missing pattern', 'pattern A from Z\nlead | C4--------------- |\nloop A'],
    ['from itself', 'pattern A from B\nlead | C4--------------- |\npattern B from A\nlead | D4--------------- |\nloop A B'],
    ['unknown instrument', 'voice x kazoo\npattern A\nlead | C4--------------- |\nloop A'],
    ['bad voice option', 'voice y flute loud\nvoice z flute volume=2\npattern A\nlead | C4--------------- |\nloop A'],
    ['bad center', 'voice y flute center=Q9\npattern A\nlead | C4--------------- |\nloop A'],
    ['music before a pattern', 'lead | C4--------------- |\npattern A\nlead | C4--------------- |\nloop A'],
    ['unknown line', 'pattern A\nflourish now\nlead | C4--------------- |\nloop A'],
    ['bad loop token', 'pattern A\nlead | C4--------------- |\nloop A^2'],
    ['bad pattern option', 'pattern A speed=3 blah\nlead | C4--------------- |\nloop A'],
    ['nothing to play', ''],
    ['duplicate voice and pattern', 'voice lead flute\npattern A\nlead | C4--------------- |\npattern A\nlead | C4--------------- |\nloop A'],
  ]
  for (const [name, body] of broken) {
    it(`reports the same errors for: ${name}`, () => {
      const text = name === 'nothing to play' ? body : head + body
      const port = compile(text)
      const orig = original.compile(text)
      expect(port.errors.length).toBeGreaterThan(0)
      expect(port.errors).toEqual(orig.errors)
      expectSameTimeline(port.intro, orig.intro)
      expectSameTimeline(port.loop, orig.loop)
    })
  }
})

describe('noteToMidi', () => {
  it('reads note names as the compiler does: C4 is 60, accidentals and lower case included', () => {
    expect(['C4', 'A4', 'c4', 'C#4', 'Db4', 'B#3', 'Cb4', 'F##2', 'Ebb2', 'C0', 'B8'].map(noteToMidi)).toEqual([
      60, 69, 60, 61, 61, 60, 59, 43, 38, 12, 119,
    ])
  })

  it('is null for anything else', () => {
    expect(['H4', 'C9', 'C-1', 'C', '4', 'C#', 'Cm', ''].map(noteToMidi)).toEqual(Array(8).fill(null))
  })
})

describe('articulations and channel effects (#1513)', () => {
  const song = (voice: string, line: string) => compile(`beats 4\nsteps 2\n${voice}\npattern A\n${line}\nloop A`)

  it("reads ' / \\ > on a note, before or after its dashes, without changing its length or accent", () => {
    const s = song('voice t trumpet', "t | C5'- D5-/ E5!\\ F5?> C5+E5' G4/> |")
    expect(s.errors).toEqual([])
    const ev = s.loop.events
    expect(ev.map((e) => e.a)).toEqual([
      ARTICULATION.mute, ARTICULATION.scoop, ARTICULATION.fall, ARTICULATION.throw, ARTICULATION.mute, ARTICULATION.scoop | ARTICULATION.throw,
    ])
    expect(ev.map((e) => e.d)).toEqual(song('voice t trumpet', 't | C5- D5- E5! F5? C5+E5 G4 |').loop.events.map((e) => e.d))
    expect(ev[2].vel).toBeCloseTo(1)
    expect(ev[3].vel).toBeCloseTo(0.48)
  })

  it('leaves a plain note without an `a`, as the original compiles it', () => {
    expect(song('voice t trumpet', 't | C5- D5- E5- F5- |').loop.events.every((e) => !('a' in e))).toBe(true)
  })

  it('a % repeat keeps the marks', () => {
    const ev = song('voice t trumpet', "t | C5'------- | % |").loop.events
    expect(ev.map((e) => e.a)).toEqual([ARTICULATION.mute, ARTICULATION.mute])
  })

  it('reads the channel options, clamped to their ranges, and nothing when they are absent', () => {
    const s = song('voice t twang echo=0.4 delay=6 fb=2 trem=5.2 tremdepth=0.3 spring=0.5 crush=3.6', 't | E2------- |')
    expect(s.errors).toEqual([])
    expect(s.voices[0]).toMatchObject({ echo: 0.4, delay: 6, fb: 0.85, trem: 5.2, tremDepth: 0.3, spring: 0.5, crush: 4 })
    const plain = song('voice t twang', 't | E2------- |').voices[0]
    for (const k of ['echo', 'delay', 'fb', 'trem', 'tremDepth', 'spring', 'crush']) expect(plain).not.toHaveProperty(k)
  })

  it('still rejects a mark it does not know', () => {
    expect(song('voice t trumpet', 't | C5* D5- E5- F5-- |').errors[0].msg).toMatch(/Can't read "C5\*"/)
  })
})
