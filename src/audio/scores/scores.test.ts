import { describe, expect, it } from 'vitest'
import { getAllLevels } from '@/levels/LevelRegistry'
import { FRENZY_INTENSITY, layerIntensity } from '@/audio/scrim/layers'
import { compile, type CompiledSong, type Timeline, type Voice } from '@/audio/scrim/score'
import { lintLayers, lintRanges } from '@/audio/scrim/lint'
import { DRUM_INSTRUMENTS, MELODIC_INSTRUMENTS } from '@/audio/scrim/synth'
import { SCORE_KEYS } from '@/audio/sfxDesign'
import { SCORES, THEME_OPTIONS, loadThemes, themesFromQuery } from './index'
import { RESULTS_CUTS } from './resultsCut'
import { daySlot } from './scoreSlot'
import { addWorldScores } from './table'

/** The game's scores before any theme option is fetched: the options are lazy chunks only `?theme=` loads (#1229). */
const EAGER_IDS = Object.keys(SCORES)
/** The level scores a world carries (`World.scores`, #1682), which `loadWorld` adds to `SCORES` in the game. */
const WORLD_SCORES = import.meta.glob<Readonly<Record<string, string>>>('../../levels/environments/biomes/*/scores.ts', { eager: true, import: 'scores' })
const WORLD_IDS = Object.values(WORLD_SCORES).flatMap((s) => Object.keys(s))
Object.values(WORLD_SCORES).forEach(addWorldScores)
// Every check below covers the theme options too.
await loadThemes(THEME_OPTIONS)

describe('game scores', () => {
  it("every level's score comes with its own world, and only the title and the results cuts with the player (#2684)", () => {
    for (const { id, biome } of getAllLevels()) expect(Object.keys(WORLD_SCORES[`../../levels/environments/biomes/${biome}/scores.ts`]), id).toContain(id)
    expect(WORLD_IDS.sort()).toEqual(getAllLevels().map((l) => l.id).sort())
    expect(EAGER_IDS.sort()).toEqual([...RESULTS_CUTS, 'title'].sort())
  })

  it('theme options are fetched on demand', () => {
    expect(THEME_OPTIONS.every((id) => SCORES[id] !== undefined)).toBe(true)
  })

  it("has a score for the title, every level and the results screen's two cuts", () => {
    const slots = Object.keys(SCORES).filter((id) => !id.includes('.'))
    expect(slots.sort()).toEqual([...RESULTS_CUTS, 'title', ...getAllLevels().map((l) => l.id)].sort())
  })

  /** A level's theme round can start before its world lands (level7, #868), so a `level<n>` slot needs no score yet. */
  it('every theme option belongs to a slot that has a score, or to a level still being built', () => {
    for (const id of Object.keys(SCORES).filter((id) => id.includes('.'))) {
      const slot = id.split('.')[0]
      expect(SCORES[slot] !== undefined || /^level\d+$/.test(slot), id).toBe(true)
    }
  })

  it('theme option names are unique across slots (`?theme=` matches by name)', () => {
    const names = THEME_OPTIONS.map((id) => id.split('.')[1])
    expect(new Set(names).size).toBe(names.length)
    expect(names, 'taken: a level\'s `.night` slot').not.toContain('night')
  })

  it('?theme= puts each named option in its slot and ignores unknown names', () => {
    const options = ['title.neon', 'title.highway', 'level1.carousel']
    expect(themesFromQuery('', options)).toEqual({})
    expect(themesFromQuery('?theme=neon', options)).toEqual({ title: 'title.neon' })
    expect(themesFromQuery('?theme=carousel,%20highway,nope', options)).toEqual({ title: 'title.highway', level1: 'level1.carousel' })
    expect(themesFromQuery('?theme=neon')).toEqual({})
  })

  it('the range lint flags a note outside its instrument', () => {
    const song = compile('voice low tuba\npattern A\nlow | C6--------------- |\nloop A')
    expect(lintRanges(song)).toEqual(['"low" (tuba) plays C6–C6; its range is E1–A#3.'])
  })

  it('the layer lint wants the tune in base: a higher layer may only double it or play under it (#415)', () => {
    const score = (leadLayer: string, extra: string) =>
      compile(`steps 1\nvoice pad strings\nvoice lead organ ${leadLayer}\nvoice top xylophone layer=lead\nvoice low brass layer=lead
pattern A
pad  | [C]--- |
lead | C5 E5 G5 E5 |
${extra}
loop A`)
    expect(lintLayers(score('', 'top  | C7 E7 G7 E7 |\nlow  | E4 G4 B4 G4 |'))).toEqual([])
    expect(lintLayers(score('layer=lead', 'top  | C7 E7 G7 E7 |'))).toEqual([
      '"lead" (layer=lead) plays above the base layer\'s top line without doubling a base voice: the tune belongs in base, layers only add.',
      '"top" (layer=lead) plays above the base layer\'s top line without doubling a base voice: the tune belongs in base, layers only add.',
    ])
    expect(lintLayers(score('', 'top  | C7 D7 G7 E7 |'))).toHaveLength(1)
  })

  for (const [id, text] of Object.entries(SCORES)) {
    it(`${id} compiles cleanly, loops, keeps every note in range and its tune in base`, () => {
      const song = compile(text)
      expect(song.errors).toEqual([])
      expect(lintRanges(song)).toEqual([])
      expect(lintLayers(song)).toEqual([])
      // one in `spareInstruments.ts` throws when the score starts: move it to `synth.ts`
      for (const v of song.voices) expect(v.drum ? DRUM_INSTRUMENTS : MELODIC_INSTRUMENTS).toContain(v.inst)
      expect(song.intro.dur).toBeGreaterThan(0)
      expect(song.loop.dur).toBeGreaterThan(0)
    })
  }

  const chainLayers = (song: CompiledSong, timeline: Timeline) =>
    new Set(timeline.events.map((e) => song.voices[e.v].layer).filter((l) => layerIntensity(l) > FRENZY_INTENSITY))

  /** Every layer up to FRENZY the score tags plays in `timeline`, and base in every bar of it. */
  function expectLayeredThrough(song: CompiledSong, timeline: Timeline) {
    const bars = timeline.sections.reduce((n, s) => n + s.bars, 0)
    const barS = timeline.dur / bars
    const upToFrenzy = (voices: Voice[]) => [...new Set(voices.map((v) => layerIntensity(v.layer)))].filter((i) => i <= FRENZY_INTENSITY).sort()
    expect(upToFrenzy(timeline.events.map((e) => song.voices[e.v]))).toEqual(upToFrenzy(song.voices))
    const baseBars = new Set(timeline.events.filter((e) => !song.voices[e.v].layer).map((e) => Math.floor(e.t / barS)))
    expect(baseBars.size).toBe(bars)
  }

  for (const [id, text] of Object.entries(SCORES)) {
    const song = compile(text)
    if (!song.voices.some((v) => v.layer)) continue
    it(`${id}'s loop has every layer it tags, and base plays all through it (a run opens on base alone)`, () => {
      expectLayeredThrough(song, song.loop)
    })
    const chain = song.voices.filter((v) => layerIntensity(v.layer) > FRENZY_INTENSITY)
    if (!chain.length) continue
    it(`${id}'s chain parts play in every bar of the loop, so a milestone is heard at once, and leave the intro, boss and sting alone (#2724)`, () => {
      const bars = song.loop.sections.reduce((n, s) => n + s.bars, 0)
      for (const voice of chain) {
        const played = song.loop.events.filter((e) => song.voices[e.v] === voice)
        expect([voice.name, new Set(played.map((e) => Math.floor(e.t / (song.loop.dur / bars) + 1e-6))).size]).toEqual([voice.name, bars])
      }
      for (const timeline of [song.intro, song.boss, song.sting]) expect(chainLayers(song, timeline).size).toBe(0)
    })
  }

  // A level's theme options are candidates for its score, so they need the boss section too.
  const levelScores = [...getAllLevels().map((l) => l.id), ...Object.keys(SCORES).filter((id) => /^level\d+\./.test(id))]
  for (const id of levelScores) {
    const song = compile(SCORES[id])
    it(`${id}'s score has a boss section on the loop's bar grid, layered like the loop, and a 2-bar sting (#598)`, () => {
      const bar = song.loop.sections[0]
      expect(song.boss.dur).toBeGreaterThan(0)
      for (const s of [...song.boss.sections, ...song.sting.sections]) {
        expect(s.barDur).toBeCloseTo(bar.barDur, 9)
        expect(s.beats).toBe(bar.beats)
      }
      expectLayeredThrough(song, song.boss)
      expect(song.sting.dur).toBeCloseTo(2 * bar.barDur, 9)
    })
  }
})

describe('score keys (SCORE_KEYS: the arcade SFX play in them)', () => {
  for (const [id, text] of Object.entries(SCORES)) {
    it(`${id}'s tonic is among its three most-played pitch classes, with its mode's third`, () => {
      const key = SCORE_KEYS[daySlot(id)]
      expect(key).toBeDefined()
      const song = compile(text)
      const weight = new Array<number>(12).fill(0)
      for (const tl of [song.intro, song.loop])
        for (const e of tl.events) if (e.m && !song.voices[e.v].drum) for (const m of e.m) weight[m % 12] += e.d
      const top3 = weight.map((w, pc) => [w, pc]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, pc]) => pc)
      const tonic = key.tonic % 12
      expect(top3).toContain(tonic)
      expect(weight[(tonic + (key.minor ? 3 : 4)) % 12]).toBeGreaterThan(weight[(tonic + (key.minor ? 4 : 3)) % 12])
    })
  }
})
