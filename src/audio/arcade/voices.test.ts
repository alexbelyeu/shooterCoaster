import { describe, expect, it, vi } from 'vitest'
import { BIOME_TYPES, type BiomeType } from '@/types/level'
import { SFX_COLOUR, SFX_COLOUR_PLACEHOLDER } from '../sfxColour'
import type { SynthCore } from '../scrim/synth'
import type { WorldAmbienceDraw } from './ambience'
import type { BakeSpec } from './recipes'

const played = vi.hoisted(() => [] as string[])

// Record what a voice plays instead of building Web Audio nodes (plain Node has none).
vi.mock('../scrim/synth', async (original) => {
  const real = await original<typeof import('../scrim/synth')>()
  const record = (what: string) => (_S: unknown, ...args: unknown[]) => {
    played.push(`${what} ${JSON.stringify(args.filter((a) => a !== node))}`)
    return node
  }
  // Any param or node, and any call on one, is itself.
  const node: object = new Proxy(() => undefined, { get: (_, key) => (key === 'toJSON' ? () => 0 : node), apply: () => node })
  return {
    ...real,
    playInstrument: record('note'),
    hitDrum: record('drum'),
    toolbox: { G: record('gain'), F: record('filter'), O: record('osc'), perc: () => 0, partial: record('partial'), noise: record('noise'), noiseSrc: record('src') },
  }
})

const { AMBIENCE_KIT } = await import('./ambience')
const { RECIPES } = await import('./recipes')

const DRAWS = import.meta.glob<WorldAmbienceDraw>('../../levels/environments/biomes/*/ambience.ts', { eager: true, import: 'ambience' })
const ambienceOf = (biome: BiomeType) => DRAWS[`../../levels/environments/biomes/${biome}/ambience.ts`](AMBIENCE_KIT)

/** What a world's bake plays for a sound. */
function heard(biome: BiomeType, id: string, ambience: BakeSpec['ambience'] = ambienceOf(biome)): string {
  played.length = 0
  const spec: BakeSpec = {
    key: { tonic: 60, minor: false }, beatS: 0.4, beats: 4, biome, ambience,
    boss: false, fireworks: false, barker: false, shelfBreak: false, overflow: false, duneSlip: false,
  }
  RECIPES.find((r) => r.id === id)!.render({} as SynthCore, {} as AudioNode, 0, spec, 0)
  return played.join('\n')
}

/** Without a world `npm run new-world` scaffolded and nobody has drawn yet. */
const DRAWN = BIOME_TYPES.filter((biome) => SFX_COLOUR[biome] !== SFX_COLOUR_PLACEHOLDER)
/** The worlds whose voice the shared JS carries: level 1's, which a world not drawn yet plays, and two whose chunks have no room (#3215). */
const SHARED: readonly BiomeType[] = ['themePark', 'gym', 'jungle']

describe("the worlds' voices (#1445)", () => {
  it.each(['fire', 'fire.prize', 'hit', 'kill.pop'])('no two worlds share a %s', (id) => {
    expect(new Set(DRAWN.map((biome) => heard(biome, id))).size).toBe(DRAWN.length)
  })

  it("every other world draws its own in its chunk, and one that doesn't plays level 1's", () => {
    for (const biome of DRAWN) expect(!ambienceOf(biome).voice, biome).toBe(SHARED.includes(biome))
    const { voice: _own, ...undrawn } = ambienceOf('desert')
    expect(heard('desert', 'hit', undrawn)).toBe(heard('themePark', 'hit'))
  })
})
