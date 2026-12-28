import { describe, expect, it } from 'vitest'
import {
  ARCADE_SOUNDS, BLAST, KILL_SOUNDS, MISS, PRIO, VOICE_BUDGET, blastImpactAt, bossHitRate, hitRate, keyNote, killRate, nextBeat, panGain, pickVoice, placedSend,
  type ArcadeSoundId, type VoiceState,
} from '../sfxDesign'
import { FRENZY } from '@/combat/comboTiers'
import { ENEMY_HIT_FLASH_MS } from '@/combat/hitFeedback'
import { spatial, SPATIAL } from '../spatial'
import { RECIPES, isOpeningSound, isUiSound } from './recipes'
import { AMBIENCE_KIT, type WorldAmbienceDraw } from './ambience'
import { SFX_COLOUR, SFX_COLOUR_PLACEHOLDER, type SfxColour } from '../sfxColour'
import { foldLoop, normalise, trimTail } from './bake'
import { DRUM_INSTRUMENTS, MELODIC_INSTRUMENTS } from '../scrim/synth'
import { BIOME_TYPES, type BiomeType } from '@/types/level'

/** Every world's ambience, drawn in its chunk, with its own sounds on it. */
const WORLDS = Object.values(import.meta.glob<WorldAmbienceDraw>('../../levels/environments/biomes/*/ambience.ts', { eager: true, import: 'ambience' }))

const voice = (prio: number, startedAt: number, endsAt: number): VoiceState => ({ prio, startedAt, endsAt })

describe('pickVoice', () => {
  it('takes a free voice first', () => {
    expect(pickVoice([voice(6, 0, 5), voice(1, 0, 0.5), voice(1, 0, 5)], 1, 1)).toBe(1)
  })

  it('steals the lowest priority, then the oldest', () => {
    const busy = [voice(3, 0.2, 9), voice(1, 0.5, 9), voice(1, 0.3, 9), voice(6, 0, 9)]
    expect(pickVoice(busy, 3, 1)).toBe(2)
    expect(pickVoice(busy, 1, 1)).toBe(2)
  })

  it('never steals a higher priority: a gunshot is dropped while only kills and cues play', () => {
    const busy = [voice(PRIO.kill, 0, 9), voice(PRIO.event, 0, 9)]
    expect(pickVoice(busy, PRIO.fire, 1)).toBe(-1)
    expect(pickVoice(busy, PRIO.event, 1)).toBe(0)
  })

  it('drops a chain clank rather than cut a gunshot when the pool is full of guns', () => {
    const guns = Array.from({ length: VOICE_BUDGET }, (_, i) => voice(ARCADE_SOUNDS.fire.prio, i * 0.01, 9))
    expect(ARCADE_SOUNDS.rideChain.prio).toBeLessThan(ARCADE_SOUNDS.fire.prio)
    expect(pickVoice(guns, ARCADE_SOUNDS.rideChain.prio, 1)).toBe(-1)
  })

  it('keeps any burst inside the budget, kills winning the pool', () => {
    const pool = Array.from({ length: VOICE_BUDGET }, () => voice(0, 0, 0))
    let dropped = 0
    for (let i = 0; i < 64 * 6; i++) {
      const prio = [PRIO.fire, PRIO.hit, PRIO.kill][i % 3]
      const now = i * 0.001
      const v = pickVoice(pool, prio, now)
      if (v < 0) dropped++
      else pool[v] = voice(prio, now, now + 1)
    }
    expect(pool).toHaveLength(VOICE_BUDGET)
    expect(dropped).toBeGreaterThan(0)
    expect(pool.filter((v) => v.prio === PRIO.kill)).toHaveLength(VOICE_BUDGET)
  })
})

describe('keyNote', () => {
  it('walks the major and minor scales, across octaves', () => {
    const f = { tonic: 65, minor: false }
    expect([0, 2, 4, 7].map((d) => keyNote(f, d))).toEqual([65, 69, 72, 77])
    expect(keyNote(f, -1)).toBe(64)
    expect(keyNote(f, 4, 1)).toBe(84)
    const a = { tonic: 69, minor: true }
    expect([0, 2, 4, 5].map((d) => keyNote(a, d))).toEqual([69, 72, 76, 77])
  })
})

describe('spatial', () => {
  const out = { pan: 0, cutoffHz: 0, wet: 0 }
  it('keeps the louder channel of a placed sound at its level wherever it pans', () => {
    for (const pan of [-1, -0.6, 0, 0.3, 0.75, 1]) {
      const a = ((pan + 1) * Math.PI) / 4
      expect(Math.max(Math.cos(a), Math.sin(a)) * panGain(pan)).toBeCloseTo(1)
    }
    expect(20 * Math.log10(panGain(0))).toBeCloseTo(3.01, 1)
    expect(panGain(1)).toBeCloseTo(1)
  })
  it('pans with the screen position and dulls with distance', () => {
    expect(spatial(0, -20, 0.8, out)).toEqual({ pan: 0, cutoffHz: 18000, wet: 1 })
    expect(spatial(80, -100, 0.8, out).pan).toBeCloseTo(0.75)
    expect(spatial(-40, -100, 0.8, out).pan).toBeCloseTo(-0.375)
    expect(spatial(0, -400, 0.8, out).cutoffHz).toBeCloseTo(2400)
    const mid = spatial(0, -125, 0.8, out).cutoffHz
    expect(mid).toBeGreaterThan(2400)
    expect(mid).toBeLessThan(18000)
  })

  it('places a sound left, right, near and far: pan, then a duller, wetter send with distance (#802)', () => {
    const at = (x: number, z: number) => {
      const { pan, cutoffHz, wet } = spatial(x, z, 0.8, out)
      return { pan, cutoffHz, send: placedSend(0.35, wet) }
    }
    const nearLeft = at(-10, -20)
    const nearRight = at(10, -20)
    const farLeft = at(-120, -300)
    const farRight = at(120, -300)
    expect(nearLeft.pan).toBeCloseTo(-0.46875)
    expect(nearRight.pan).toBeCloseTo(0.46875)
    expect(farLeft.pan).toBeCloseTo(-0.375)
    expect(farRight.pan).toBeCloseTo(0.375)
    // Inside nearM the send is the sound's own; past farM it is `farWet` times it.
    expect(nearLeft.send).toBeCloseTo(0.35)
    expect(nearRight.send).toBe(nearLeft.send)
    expect(farLeft.send).toBeCloseTo(0.35 * SPATIAL.farWet)
    expect(farRight.send).toBe(farLeft.send)
    expect(farLeft.cutoffHz).toBeCloseTo(SPATIAL.farHz)
    const mid = at(0, -125).send
    expect(mid).toBeGreaterThan(nearLeft.send)
    expect(mid).toBeLessThan(farLeft.send)
  })

  it('never sends past unity', () => {
    expect(placedSend(0.6, SPATIAL.farWet)).toBe(1)
    expect(placedSend(0.2, 1)).toBe(0.2)
  })

  it('pans a sound behind the camera fully to its side', () => {
    expect(spatial(5, 10, 0.8, out).pan).toBeCloseTo(0.75)
    expect(spatial(-5, 10, 0.8, out).pan).toBeCloseTo(-0.75)
  })
})

describe('nextBeat', () => {
  const out = { t: 0, beatInBar: 0 }
  it('lands on the next beat of the grid, with its place in the bar', () => {
    expect(nextBeat(10.1, 10, 0.5, 4, 0.02, out)).toEqual({ t: 10.5, beatInBar: 1 })
    expect(nextBeat(11.49, 10, 0.5, 4, 0.02, out)).toEqual({ t: 12, beatInBar: 0 })
    expect(nextBeat(11.47, 10, 0.5, 4, 0.02, out).t).toBe(11.5)
  })

  it('waits for the score to start', () => {
    expect(nextBeat(9, 10, 0.5, 4, 0.02, out)).toEqual({ t: 10, beatInBar: 0 })
  })
})

describe('rates', () => {
  it('pitch climbs with the combo and the boss damage, within an octave', () => {
    expect(killRate(0)).toBe(1)
    expect(killRate(12)).toBeGreaterThan(killRate(4))
    expect(killRate(7)).toBe(killRate(4))
    expect(killRate(99)).toBe(killRate(15))
    expect(hitRate(15)).toBeGreaterThan(hitRate(0))
    expect(bossHitRate(0.2)).toBeGreaterThan(bossHitRate(1))
    expect(bossHitRate(0)).toBeLessThan(2)
  })
})

describe('recipes', () => {
  it('every arcade sound has exactly one recipe (the shared ones or a world\'s own), and every kill timbre a body', () => {
    const worlds = WORLDS.flatMap((draw) => draw(AMBIENCE_KIT).sounds ?? []).filter((r) => r.id !== 'miss')
    const ids = [...RECIPES, ...worlds].map((r) => r.id).concat('miss').sort()
    expect(ids).toEqual((Object.keys(ARCADE_SOUNDS) as ArcadeSoundId[]).sort())
    for (const sound of KILL_SOUNDS) expect(ids).toContain(`kill.${sound}`)
  })

  it.each(['fire', 'fire.prize'] as const)('%s stays dry and short, so it is silent within 150 ms', (id) => {
    const fire = RECIPES.find((r) => r.id === id)!
    const spec = { key: { tonic: 60, minor: false }, beatS: 0.4, beats: 4, biome: 'themePark' as const, boss: false, fireworks: false, barker: false, ambience: null, shelfBreak: false, overflow: false, duneSlip: false }
    expect(ARCADE_SOUNDS[id].send).toBe(0)
    expect(fire.lengthS(spec, 0)).toBeLessThanOrEqual(0.16)
  })

  it('the UI bus, past the pause gate, is exactly the menu and countdown sounds', () => {
    const ui = (Object.keys(ARCADE_SOUNDS) as ArcadeSoundId[]).filter((id) => ARCADE_SOUNDS[id].bus === 'ui').sort()
    const uiPrio = (Object.keys(ARCADE_SOUNDS) as ArcadeSoundId[]).filter((id) => ARCADE_SOUNDS[id].prio === PRIO.ui).sort()
    expect(ui).toEqual(uiPrio)
    expect(ui).toEqual(['countGo', 'countReady', 'uiBack', 'uiLaunch', 'uiSelect', 'uiWhoosh'])
  })

  it('kills outrank hits and guns, level cues outrank every combat sound, and kills sit 6 dB over the gun', () => {
    expect(ARCADE_SOUNDS['kill.pop'].prio).toBeGreaterThan(ARCADE_SOUNDS.hit.prio)
    expect(ARCADE_SOUNDS.hit.prio).toBeGreaterThan(ARCADE_SOUNDS.fire.prio)
    expect(ARCADE_SOUNDS.waveTell.prio).toBeGreaterThan(ARCADE_SOUNDS['kill.payout'].prio)
    for (const id of ['fire', 'fire.prize'] as const) expect(ARCADE_SOUNDS['kill.pop'].db).toBeGreaterThanOrEqual(ARCADE_SOUNDS[id].db + 6)
  })
})

describe('the opening sounds, which the loading screen waits for (#2996)', () => {
  const ids = Object.keys(ARCADE_SOUNDS) as ArcadeSoundId[]

  it('hold every gun, hit, miss, kill, countdown and menu sound', () => {
    const early = ids.filter((id) => /^(fire|kill)(\.|$)|^(hit|miss|count|ui[A-Z])/.test(id))
    expect(early.filter((id) => !isOpeningSound(id))).toEqual([])
    expect(ids.filter((id) => isUiSound(id) && !isOpeningSound(id))).toEqual([])
  })

  it.each(BIOME_TYPES)('stay a short bake in %s', (biome) => {
    const spec = { key: { tonic: 60, minor: false }, beatS: 0.5, beats: 4, biome, boss: true, fireworks: true, barker: true, ambience: WORLDS[0](AMBIENCE_KIT), shelfBreak: true, overflow: true, duneSlip: true }
    const seconds = RECIPES.filter((r) => isOpeningSound(r.id) && (!r.when || r.when(spec)))
      .reduce((s, r) => s + (r.variants ?? 1) * r.lengthS(spec, 0), 0)
    expect(seconds).toBeLessThan(22)
  })
})

describe('the Showstopper (#2367)', () => {
  const amp = (db: number) => Math.pow(10, db / 20)

  it.each([0, 0.08, 0.3])('spaces out a few of ten kills landing %f s after it and swallows the rest', (now) => {
    const at: number[] = []
    for (let n = 0; n < 10; n++) {
      const t = blastImpactAt(n, at[at.length - 1] ?? 0, now)
      if (t >= 0) at.push(t)
    }
    expect(at).toHaveLength(BLAST.kills)
    expect(at[0]).toBeGreaterThanOrEqual(now)
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeCloseTo(BLAST.stepS)
  })

  it('folds in a kill whose pop runs in FRENZY slow-mo', () => {
    expect(BLAST.foldS).toBeGreaterThan(ENEMY_HIT_FLASH_MS / 1000 / FRENZY.timeScale)
  })

  it('stands over its kills even if every one it lets through peaked at once', () => {
    const kills = BLAST.kills * amp(ARCADE_SOUNDS['kill.pop'].db + BLAST.db)
    expect(kills).toBeLessThan(amp(ARCADE_SOUNDS.showstopper.db))
  })

  it('no gun, hit or kill steals its voice', () => {
    for (const id of ['showstopper', 'showstopperLoad', 'showstopperSting'] as const) expect(ARCADE_SOUNDS[id].prio).toBeGreaterThan(PRIO.kill)
  })
})

describe('world colours (#1445)', () => {
  const colours = BIOME_TYPES.map((biome) => SFX_COLOUR[biome])
  const spec = (biome: BiomeType) => ({ key: { tonic: 60, minor: false }, beatS: 0.4, beats: 4, biome, boss: true, fireworks: false, barker: false, ambience: null, shelfBreak: false, overflow: false, duneSlip: false })
  // A cue only one world plays (Ocean's jellyfish, whale song and Rogue Wave) is that world's own, not its colour: leave it out.
  const worldCue = (r: (typeof RECIPES)[number]) => !!r.when && new Set(BIOME_TYPES.map((b) => r.when!(spec(b)))).size > 1
  const LEVEL_CUES = ['jellyCharge', 'jellyPop', 'whaleSong', 'whaleRam', 'ropeBite', 'cheer', 'fireBell']
  const bakeS = (biome: BiomeType) => RECIPES.reduce((s, r) => s + (LEVEL_CUES.includes(r.id) || worldCue(r) || (r.when && !r.when(spec(biome))) ? 0 : (r.variants ?? 1) * r.lengthS(spec(biome), 0)), 0)

  it('no two worlds share a gun, a hit, a kill accent, a tier instrument or a thump', () => {
    for (const pick of [(c: SfxColour) => c.gun, (c: SfxColour) => c.hit, (c: SfxColour) => c.kill, (c: SfxColour) => c.tier.inst, (c: SfxColour) => c.thump.join('+')]) {
      const own = colours.filter((c) => c !== SFX_COLOUR_PLACEHOLDER)
      expect(new Set(own.map(pick)).size).toBe(own.length)
    }
  })

  it('plays only the score engine instruments and drums', () => {
    for (const c of colours) {
      expect(MELODIC_INSTRUMENTS).toContain(c.tier.inst)
      for (const drum of c.thump) expect(DRUM_INSTRUMENTS).toContain(drum)
    }
  })

  it('leaves the shared bake the same length in every world', () => {
    for (const biome of BIOME_TYPES) expect(bakeS(biome)).toBeCloseTo(bakeS('themePark'), 6)
  })
})

describe('a miss (#2657)', () => {
  /** Each world's `miss` layers as drawn, e.g. `['bandpass', 2700, …]`. */
  const drawn = () => {
    const misses: unknown[][] = []
    const kit = { ...AMBIENCE_KIT, tone: (...a: unknown[]) => a, hiss: (...a: unknown[]) => a, miss: (...a: unknown[]) => void misses.push(a) }
    for (const draw of WORLDS) draw(kit as unknown as typeof AMBIENCE_KIT)
    return misses
  }

  it('every world draws one, and no two lead with the same shape within a tenth of its pitch', () => {
    expect(drawn()).toHaveLength(BIOME_TYPES.length)
    const leads = drawn().map(([lead]) => lead as [string, number])
    for (const [i, [shape, f]] of leads.entries()) {
      for (const [other, g] of leads.slice(i + 1)) if (shape === other) expect(Math.max(f, g) / Math.min(f, g), `${shape} ${f} and ${g}`).toBeGreaterThan(1.1)
    }
  })

  it('is the first voice a full pool drops, and takes only another miss\'s', () => {
    const busy = Array.from({ length: VOICE_BUDGET }, (_, i) => voice(i === 5 ? PRIO.miss : PRIO.ambient, i, 100))
    expect(pickVoice(busy, PRIO.ambient, 50)).toBe(5)
    expect(pickVoice(busy.filter((v) => v.prio !== PRIO.miss), PRIO.miss, 50)).toBe(-1)
    for (const id of Object.keys(ARCADE_SOUNDS) as ArcadeSoundId[]) if (id !== 'miss') expect(ARCADE_SOUNDS[id].prio, id).toBeGreaterThan(PRIO.miss)
  })

  it('never has more than two sounding, at its slowest rate', () => {
    expect(Math.ceil(MISS.lengthS / 0.9 / MISS.gapS)).toBeLessThanOrEqual(2)
  })
})

describe('bake helpers', () => {
  it('trims the silence after a sound and fades its last samples', () => {
    const x = new Float32Array(1000)
    for (let i = 0; i < 300; i++) x[i] = Math.sin(i) * (1 - i / 300)
    const y = trimTail(x, 44100)
    expect(y.length).toBeLessThanOrEqual(300)
    expect(y.length).toBeGreaterThan(250)
    expect(Math.abs(y[y.length - 1])).toBeLessThan(1e-3)
  })

  it('folds a loop tail back onto its start', () => {
    const y = foldLoop(Float32Array.from([1, 2, 3, 4, 5, 6]), 4)
    expect([...y]).toEqual([6, 8, 3, 4])
  })

  it('normalises to a 0 dBFS peak', () => {
    const x = Float32Array.from([0.1, -0.25, 0.2])
    normalise(x)
    expect(Math.max(...x.map(Math.abs))).toBe(1)
  })
})
