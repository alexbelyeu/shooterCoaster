import { describe, expect, it } from 'vitest'
import { compile, DRUMS, noteToMidi } from './score'
import { INSTRUMENT_RANGES, lintInstruments, lintRanges, MELODIC } from './lint'
import { addSpareInstruments, SPARE_DRUM_INSTRUMENTS, SPARE_MELODIC_INSTRUMENTS } from './spareInstruments'
import * as shipped from './synth'
import { createCore, createSynth, fallStart, WORLD_INSTRUMENTS } from './synth'
import FORMAT from '../../../docs/audio/SCORE-FORMAT.md?raw'

addSpareInstruments()
const MELODIC_INSTRUMENTS = [...shipped.MELODIC_INSTRUMENTS, ...SPARE_MELODIC_INSTRUMENTS]
const DRUM_INSTRUMENTS = [...shipped.DRUM_INSTRUMENTS, ...SPARE_DRUM_INSTRUMENTS]
const ARCADE_INSTRUMENTS = [...shipped.ARCADE_INSTRUMENTS, 'rain']

const PALETTE: Record<string, string> = import.meta.glob('../../../docs/audio/palette/*.scrim', { query: '?raw', import: 'default', eager: true })
const WORLD_DEMOS: Record<string, string> = import.meta.glob('../../../docs/audio/palette/world/*.scrim', { query: '?raw', import: 'default', eager: true })
/** World demos of a score-format feature rather than an instrument. */
const FORMAT_DEMOS = new Set(['tapestop', 'windown'])
const paletteScore = (name: string) => PALETTE[`../../../docs/audio/palette/${name}.scrim`]

const midi = (name: string) => {
  const m = noteToMidi(name)
  if (m === null) throw new Error(`bad note ${name}`)
  return m
}

function documented() {
  const start = FORMAT.indexOf('\n## Instruments')
  const section = FORMAT.slice(start, FORMAT.indexOf('\n## ', start + 1))
  const melodic: string[] = [], drums: string[] = []
  const ranges: Record<string, [number, number]> = {}
  for (const line of section.split('\n')) {
    const list = /^- (Melodic|Drums): (.*)$/.exec(line)
    if (list) (list[1] === 'Melodic' ? melodic : drums).push(...[...list[2].matchAll(/`(\w+)`/g)].map((m) => m[1]))
    const row = /^\| `(\w+)` \| (melodic|drum) \| ([^|]+) \|/.exec(line)
    if (!row) continue
    if (row[2] === 'drum') { drums.push(row[1]); continue }
    melodic.push(row[1])
    const [lo, hi] = row[3].trim().split('–')
    ranges[row[1]] = [midi(lo), midi(hi)]
  }
  return { melodic, drums, ranges }
}

describe('instrument list', () => {
  const doc = documented()

  it('SCORE-FORMAT.md names every instrument the synth has, and nothing else', () => {
    expect([...doc.melodic].sort()).toEqual([...MELODIC_INSTRUMENTS].sort())
    expect([...doc.drums].sort()).toEqual([...DRUM_INSTRUMENTS].sort())
  })

  it('the compiler accepts exactly the synth\'s instruments', () => {
    expect([...MELODIC].sort()).toEqual([...MELODIC_INSTRUMENTS].sort())
    expect([...DRUMS].sort()).toEqual([...DRUM_INSTRUMENTS].sort())
  })

  it('the lint names a voice whose instrument the synth lacks', () => {
    expect(lintInstruments(compile('voice x kazoo\nvoice y bell\nvoice z kick'))).toEqual(['Unknown instrument "kazoo".'])
  })

  it('every melodic instrument has a lint range, and the documented ones match it', () => {
    for (const name of MELODIC_INSTRUMENTS) expect(INSTRUMENT_RANGES[name], name).toBeDefined()
    for (const [name, range] of Object.entries(doc.ranges)) expect(INSTRUMENT_RANGES[name], name).toEqual(range)
  })
})

describe('palette scores', () => {
  it.each(['palette-melodic', 'palette-drums', 'palette-groove'])('%s compiles, keeps every note in range and uses only the arcade palette', (name) => {
    const song = compile(paletteScore(name))
    expect(song.errors).toEqual([])
    expect(lintRanges(song)).toEqual([])
    for (const v of song.voices) expect(ARCADE_INSTRUMENTS, v.inst).toContain(v.inst)
  })

  it('each world instrument has a demo score that compiles, keeps its notes in range and plays it alone', () => {
    const demos = Object.entries(WORLD_DEMOS).map(([file, text]) => [file.replace(/^.*\/(\w+)\.scrim$/, '$1'), text])
    const named = new Set<string>()
    for (const [name, text] of demos) {
      const song = compile(text)
      expect(song.errors, name).toEqual([])
      expect(lintRanges(song), name).toEqual([])
      // the score-format demos (#1532) play their feature in its level's band, whatever palette that takes
      if (FORMAT_DEMOS.has(name)) continue
      for (const v of song.voices) {
        expect(WORLD_INSTRUMENTS, name).toContain(v.inst)
        named.add(v.inst)
      }
    }
    expect([...named].sort()).toEqual([...WORLD_INSTRUMENTS].sort())
  })

  it('the groove is eight bars', () => {
    const song = compile(paletteScore('palette-groove'))
    const bar = song.loop.sections[0].barDur
    expect(song.loop.dur / bar).toBeCloseTo(8, 6)
  })
})

/** An AudioParam that records what is scheduled on it: [method, value, time]. */
class FakeParam {
  value = 0
  events: [string, number, number][] = []
  setValueAtTime(v: number, t: number) { this.events.push(['set', v, t]); return this }
  linearRampToValueAtTime(v: number, t: number) { this.events.push(['linear', v, t]); return this }
  exponentialRampToValueAtTime(v: number, t: number) { this.events.push(['exp', v, t]); return this }
  setTargetAtTime(v: number, t: number) { this.events.push(['target', v, t]); return this }
  cancelScheduledValues() { return this }
}
const PARAMS = ['gain', 'frequency', 'Q', 'detune', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release'] as const
class FakeNode {
  disconnected = false
  constructor() { for (const p of PARAMS) (this as Record<string, unknown>)[p] = new FakeParam() }
  connect<T>(n: T) { return n }
  disconnect() { this.disconnected = true }
}
class FakeSource extends FakeNode {
  started: number | null = null
  stopped: number | null = null
  onended: (() => void) | null = null
  start(t = 0) { this.started = t }
  stop(t = 0) { this.stopped = t }
  setPeriodicWave() {}
}
function fakeContext() {
  const made: FakeNode[] = []
  const node = <T extends FakeNode>(n: T) => (made.push(n), n)
  const sampleRate = 8000
  const ctx = {
    sampleRate,
    currentTime: 0,
    createGain: () => node(new FakeNode()),
    createBiquadFilter: () => node(new FakeNode()),
    createStereoPanner: () => node(new FakeNode()),
    createWaveShaper: () => node(new FakeNode()),
    createConvolver: () => node(new FakeNode()),
    createDynamicsCompressor: () => node(new FakeNode()),
    createDelay: (max = 1) => node(Object.assign(new FakeNode(), { delayTime: new FakeParam(), max })),
    createOscillator: () => node(new FakeSource()),
    createBufferSource: () => node(new FakeSource()),
    createPeriodicWave: () => ({}),
    createBuffer: (_ch: number, len: number, sr: number) => ({ duration: len / sr, getChannelData: () => new Float32Array(len) }),
  }
  return { ctx: ctx as unknown as BaseAudioContext, made }
}

describe('arcade and world instruments free their nodes', () => {
  it.each([...ARCADE_INSTRUMENTS, ...WORLD_INSTRUMENTS])('%s: every source stops, and every node disconnects once the last one ends', (inst) => {
    const drum = DRUMS.includes(inst)
    const song = compile(`beats 2\nsteps 1\nvoice x ${inst}\npattern A\nx | ${drum ? 'X.' : 'C4-'} |\nloop A`)
    expect(song.errors).toEqual([])
    const { ctx, made } = fakeContext()
    const synth = createSynth(createCore(ctx), ctx.destination)
    const session = synth.session(song)
    const before = made.length
    session.play(song.loop.events[0], 1)
    const note = made.slice(before)
    const sources = note.filter((n): n is FakeSource => n instanceof FakeSource)
    expect(sources.length).toBeGreaterThan(0)
    for (const s of sources) {
      expect(s.started).not.toBeNull()
      expect(s.stopped!).toBeGreaterThan(s.started!)
      expect(s.onended).toBeTypeOf('function')
    }
    for (const s of sources.slice(0, -1)) s.onended!()
    expect(note.some((n) => n.disconnected)).toBe(false)
    sources[sources.length - 1].onended!()
    expect(note.filter((n) => !n.disconnected)).toEqual([])
    synth.dispose()
  })

  it('distguitar\'s 10 amp and cab nodes follow the session bus, send bus and channel, counted and disconnected with them', () => {
    const song = compile('beats 2\nsteps 1\nvoice g distguitar\npattern A\ng | E2+B2- |\nloop A')
    const { ctx, made } = fakeContext()
    const synth = createSynth(createCore(ctx), ctx.destination)
    const chainNodes = synth.nodeCount()
    const before = made.length
    synth.session(song)
    const amp = made.slice(before + 5)
    expect(amp.length).toBe(10)
    expect(synth.nodeCount() - chainNodes).toBe(2 + 4 + amp.length)
    synth.dispose()
    expect(amp.filter((n) => !n.disconnected)).toEqual([])
  })

  it('a voice\'s channel effects (#1513) are built only when written, counted, and stopped and disconnected with the session', () => {
    const plain = compile('beats 2\nsteps 1\nvoice g melodica\npattern A\ng | C4- |\nloop A')
    const fx = compile('beats 2\nsteps 1\nvoice g melodica crush=4 trem=5 spring=0.3\npattern A\ng | C4> D4 |\nloop A')
    const { ctx, made } = fakeContext()
    const synth = createSynth(createCore(ctx), ctx.destination)
    const base = synth.nodeCount()
    synth.session(plain)
    const channel = synth.nodeCount() - base
    const before = made.length
    synth.session(fx)
    // after the bus, send bus and channel: crush 2, tremolo 3 (its LFO), spring tank 12, and the echo a `>` throw asks for, 5
    const effects = made.slice(before + 5)
    expect(effects.length).toBe(2 + 3 + 12 + 5)
    expect(synth.nodeCount() - base - channel).toBe(channel + effects.length)
    const lfos = effects.filter((n): n is FakeSource => n instanceof FakeSource)
    expect(lfos.length).toBe(1)
    synth.dispose()
    expect(lfos[0].stopped).not.toBeNull()
    expect(effects.filter((n) => !n.disconnected)).toEqual([])
  })
})

const params = (n: FakeNode | undefined) => n as unknown as Record<'frequency' | 'playbackRate' | 'delayTime', FakeParam>

describe('articulations and echo time on the synth (#1535)', () => {
  /** Plays every event of the song's loop into one session; returns the nodes each note made. */
  function playAll(text: string) {
    const song = compile(text)
    expect(song.errors).toEqual([])
    const { ctx, made } = fakeContext()
    const synth = createSynth(createCore(ctx), ctx.destination)
    const session = synth.session(song)
    return song.loop.events.map((ev) => {
      const before = made.length
      session.play(ev, 1 + ev.t, song.loop.sections[ev.s])
      return { ev, nodes: made.slice(before) }
    })
  }
  /** What the note's string (its buffer source) had scheduled on its playback rate. */
  const rate = (nodes: FakeNode[]) => nodes.filter((n) => n instanceof FakeSource).flatMap((n) => params(n).playbackRate.events)

  it('a scoop reaches `guitar`, and a `~` slide never does, into a muted, falling or plain note', () => {
    const [plain, scoop, slideMute, slideFall, slide] = playAll('beats 5\nsteps 1\nvoice g guitar\npattern A\ng | C3 E3/ ~G3\' ~A3\\ ~C4 |\nloop A')
    expect(rate(plain.nodes)).toEqual([])
    const s = rate(scoop.nodes)
    expect(s.map((e) => e[0])).toEqual(['set', 'exp'])
    expect(s[0][2]).toBeCloseTo(1 + scoop.ev.t, 9)
    expect(s[0][1] / s[1][1]).toBeCloseTo(Math.pow(2, -3 / 12), 6)
    // a mute damps the string and leaves its pitch; a fall starts at the note's own pitch, after its onset
    expect(rate(slideMute.nodes)).toEqual([])
    const f = rate(slideFall.nodes)
    expect(f.map((e) => e[0])).toEqual(['set', 'exp'])
    expect(f[0][2]).toBeGreaterThan(1 + slideFall.ev.t)
    expect(rate(slide.nodes)).toEqual([])
  })

  it('a fall starts 40 % in, never inside the 60 ms attack bend or a glide, and before the note ends', () => {
    expect(fallStart(1, 0)).toBeCloseTo(0.4, 9)
    expect(fallStart(0.1, 0)).toBeCloseTo(0.06, 9)
    expect(fallStart(0.2, 0.08)).toBeCloseTo(0.08, 9)
    expect(fallStart(0.05, 0)).toBeCloseTo(0.04, 9)
  })

  it.each(['whistle', 'melodica', 'talkingdrum'])('%s: a fall on a short note leaves its attack bend whole', (inst) => {
    // a sixteenth at 150 bpm is 100 ms: 40 % in would be 40 ms, inside the bend
    const [{ ev, nodes }] = playAll(`tempo 150\nbeats 1\nsteps 4\nvoice x ${inst}\npattern A\nx | C5\\ . . . |\nloop A`)
    const t = 1 + ev.t
    const osc = nodes.find((n) => n instanceof FakeSource && params(n).frequency.events.some((e) => e[0] === 'set' && e[2] > t))
    const sets = params(osc).frequency.events.filter((e) => e[0] === 'set' && e[2] > t)
    expect(sets.length).toBe(1)
    expect(sets[0][2] - t).toBeGreaterThanOrEqual(0.06 - 1e-9)
    expect(sets[0][2] - t).toBeLessThan(ev.d)
  })

  it('an echo re-times to each section\'s tempo, its delay line long enough for the slowest', () => {
    const song = compile('tempo 120\nbeats 2\nsteps 4\nvoice m melodica echo=0.3 delay=3\npattern A\nm | C4--- D4--- |\npattern B tempo=80\nm | E4--- F4--- |\nloop A\nboss B\nsting A')
    expect(song.errors).toEqual([])
    const { ctx, made } = fakeContext()
    const synth = createSynth(createCore(ctx), ctx.destination)
    const session = synth.session(song)
    const line = made.find((n) => 'max' in n) as unknown as { max: number; delayTime: FakeParam }
    expect(line.delayTime.value).toBeCloseTo(3 * 60 / 120 / 4, 9)
    expect(line.max).toBeGreaterThanOrEqual(3 * 60 / 80 / 4)
    session.play(song.loop.events[0], 1, song.loop.sections[0])
    expect(line.delayTime.events).toEqual([])
    session.play(song.boss.events[0], 2, song.boss.sections[0])
    session.play(song.boss.events[1], 2.5, song.boss.sections[0])
    expect(line.delayTime.events).toEqual([['target', 3 * 60 / 80 / 4, 2]])
    session.play(song.loop.events[0], 3, song.loop.sections[0])
    expect(line.delayTime.events[1]).toEqual(['target', 3 * 60 / 120 / 4, 3])
    synth.dispose()
  })

  it('twang\'s tremolo is one channel insert (3 nodes, its LFO running for the session), not 3 nodes a note', () => {
    const song = compile('beats 2\nsteps 1\nvoice g twang\npattern A\ng | E2 G2 |\nloop A')
    const { ctx, made } = fakeContext()
    const synth = createSynth(createCore(ctx), ctx.destination)
    const base = synth.nodeCount()
    const before = made.length
    const session = synth.session(song)
    const lfos = made.slice(before).filter((n): n is FakeSource => n instanceof FakeSource)
    expect(lfos.length).toBe(1)
    // the bus, send bus, the channel's 4, the tremolo's 3 and the spring tank's 12
    expect(synth.nodeCount() - base).toBe(2 + 4 + 3 + 12)
    const atNote = made.length
    session.play(song.loop.events[0], 1)
    expect(made.slice(atNote).filter((n) => n instanceof FakeSource && params(n).frequency.events.length)).toEqual([])
    synth.dispose()
    expect(lfos[0].stopped).not.toBeNull()
  })
})
