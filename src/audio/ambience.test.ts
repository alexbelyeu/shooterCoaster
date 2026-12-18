import { describe, it, expect } from 'vitest'
import { createRng, hashString } from '@/utils/rng'
import { BIOME_TYPES } from '@/types/level'
import { ARCADE_SOUNDS } from './sfxDesign'
import { AMBIENCE_DETAILS, AMBIENCE_DUCK, DETAIL_EVERY_S, DETAIL_M, ambienceGain, nextAmbienceDetail, type AmbienceSpec, type AmbienceState } from './ambience'
import { AMBIENCE_KIT, type WorldAmbienceDraw } from './arcade/ambience'

/** Each world's levels and schedule, from the drawing in its chunk. */
const AMBIENCE: Record<string, AmbienceSpec> = Object.fromEntries(
  Object.entries(import.meta.glob<WorldAmbienceDraw>('../levels/environments/biomes/*/ambience.ts', { eager: true, import: 'ambience' }))
    .map(([path, draw]) => [path.replace(/^.*biomes\/([^/]+)\/ambience\.ts$/, '$1'), draw(AMBIENCE_KIT).spec]),
)

/** Every world's details, drawn: the bake indexes them by variant, so a short list bakes nothing (Theme Park played silent). */
const DETAIL_COUNTS = Object.entries(
  import.meta.glob<WorldAmbienceDraw>('../levels/environments/biomes/*/ambience.ts', { eager: true, import: 'ambience' }),
).map(([path, draw]) => [path, draw(AMBIENCE_KIT).details.length] as const)

describe('ambience beds (#1446)', () => {
  it('gives every world exactly AMBIENCE_DETAILS details', () => {
    expect(DETAIL_COUNTS.length).toBeGreaterThan(0)
    for (const [path, n] of DETAIL_COUNTS) expect(n, path).toBe(AMBIENCE_DETAILS)
  })

  it('draws every world\'s bed and details in a bounded number of voices (an endless loop hung Sky Harbour\'s bake)', () => {
    let calls = 0
    // A node, param or voice that answers anything; a detail that draws runaway voices throws instead of hanging.
    const stub: object = new Proxy(function () {}, {
      get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : stub),
      apply: () => {
        if (++calls > 5000) throw new Error('runaway detail')
        return stub
      },
    })
    const kit = Object.fromEntries(Object.entries(AMBIENCE_KIT).map(([k, v]) => [k, k === 'rand' ? v : stub])) as typeof AMBIENCE_KIT
    const draws = import.meta.glob<WorldAmbienceDraw>('../levels/environments/biomes/*/ambience.ts', { eager: true, import: 'ambience' })
    for (const [path, draw] of Object.entries(draws)) {
      const { bed, details } = draw(kit)
      for (const [name, voice] of [['bed', bed], ...details.map((d, i) => [`detail ${i}`, d] as const)] as const) {
        calls = 0
        expect(() => voice(stub as never, stub as never, 1, 5), `${path} ${name}`).not.toThrow()
      }
    }
  })

  const dbOf = (gain: number) => 20 * Math.log10(gain)
  const state = (over: Partial<AmbienceState> = {}): AmbienceState => ({ on: true, frenzy: false, bossUntil: -Infinity, ...over })

  it('gives every biome a bed and details that sit well under the gun', () => {
    expect(Object.keys(AMBIENCE).sort()).toEqual([...BIOME_TYPES].sort())
    for (const [biome, spec] of Object.entries(AMBIENCE)) {
      // Peaks: a low bed (the volcano's rumble) needs a higher peak for the same loudness, so the margin is the detail's.
      expect(ARCADE_SOUNDS.ambience.db + spec.bedDb, biome).toBeLessThanOrEqual(ARCADE_SOUNDS.fire.db - 8)
      expect(ARCADE_SOUNDS['ambience.detail'].db + (spec.detailDb ?? 0), biome).toBeLessThanOrEqual(ARCADE_SOUNDS.fire.db - 5)
      expect(spec.width, biome).toBeGreaterThan(0)
      expect(spec.width, biome).toBeLessThanOrEqual(1)
      expect((spec.detailEveryS ?? DETAIL_EVERY_S)[0], biome).toBeGreaterThan(1)
      expect((spec.detailEveryS ?? DETAIL_EVERY_S)[1], biome).toBeGreaterThanOrEqual((spec.detailEveryS ?? DETAIL_EVERY_S)[0])
      expect((spec.detailM ?? DETAIL_M)[1], biome).toBeGreaterThanOrEqual((spec.detailM ?? DETAIL_M)[0])
    }
  })

  it('plays only while the run is on screen', () => {
    expect(ambienceGain(AMBIENCE.desert, state({ on: false }), 0)).toBe(0)
    expect(dbOf(ambienceGain(AMBIENCE.desert, state(), 0))).toBeCloseTo(ARCADE_SOUNDS.ambience.db + AMBIENCE.desert.bedDb)
  })

  it('ducks under the FRENZY lift and a boss cue, and comes back once the cue has passed', () => {
    const full = dbOf(ambienceGain(AMBIENCE.ocean, state(), 10))
    expect(dbOf(ambienceGain(AMBIENCE.ocean, state({ frenzy: true }), 10)) - full).toBeCloseTo(AMBIENCE_DUCK.frenzyDb)
    expect(dbOf(ambienceGain(AMBIENCE.ocean, state({ bossUntil: 12 }), 10)) - full).toBeCloseTo(AMBIENCE_DUCK.bossDb)
    expect(dbOf(ambienceGain(AMBIENCE.ocean, state({ bossUntil: 12 }), 12))).toBeCloseTo(full)
  })

  it('schedules each detail inside its gap and range, every variant in turn, the same for the same seed', () => {
    const spec = AMBIENCE.jungle
    const d = { at: 0, variant: 0, rate: 1, x: 0, z: 0 }
    const rng = createRng(hashString('ambience:jungle'))
    const variants = new Set<number>()
    let bad = 0
    for (let i = 0, now = 0; i < 500; i++, now = d.at) {
      nextAmbienceDetail(spec, now, rng, d)
      const gap = d.at - now
      const dist = Math.hypot(d.x, d.z)
      const [minS, maxS] = spec.detailEveryS ?? DETAIL_EVERY_S
      const [nearM, farM] = spec.detailM ?? DETAIL_M
      if (gap < minS || gap > maxS || dist < nearM - 1e-9 || dist > farM + 1e-9 || d.rate < 0.9 || d.rate > 1.1) bad++
      variants.add(d.variant)
    }
    expect(bad).toBe(0)
    expect([...variants].sort()).toEqual(Array.from({ length: AMBIENCE_DETAILS }, (_, i) => i))
    const first = (seed: number) => ({ ...nextAmbienceDetail(spec, 0, createRng(seed), { at: 0, variant: 0, rate: 1, x: 0, z: 0 }) })
    expect(first(7)).toEqual(first(7))
  })
})
