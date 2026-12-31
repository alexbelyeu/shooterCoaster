/** The instruments of each world's combo tiers (#1445): pure data, apart from `sfxDesign.ts` so it loads with the arcade bake, not at startup. */
import type { BiomeType } from '@/types/level'

export interface SfxColour {
  /** The score instrument the 5× payout runs up the key on from `octave`; the 3× ring is an octave above it. */
  tier: { inst: string; octave: number }
  /** The 2× thump's two drums (score drums). */
  thump: readonly [string, string]
}

/** What a world `npm run new-world` scaffolds plays until its sound brief: themePark's colour, which `arcade.test.ts` lets it share. */
export const SFX_COLOUR_PLACEHOLDER: SfxColour = { tier: { inst: 'glock', octave: 1 }, thump: ['kick', 'tomlo'] }

/** Each world's, from its brief in `docs/audio/SOUND-BIBLE.md` (#1430). Its gun, hit and kill are drawn: `WorldAmbience.voice`. */
export const SFX_COLOUR: Record<BiomeType, SfxColour> = {
  themePark: { tier: { inst: 'glock', octave: 1 }, thump: ['kick', 'tomlo'] },
  desert: { tier: { inst: 'banjo', octave: 1 }, thump: ['kick', 'block'] },
  ocean: { tier: { inst: 'steeldrum', octave: 0 }, thump: ['kick808', 'rim'] },
  arctic: { tier: { inst: 'celesta', octave: 1 }, thump: ['tommid', 'tri'] },
  volcanic: { tier: { inst: 'bell', octave: 0 }, thump: ['bigkick', 'tomlo'] },
  gym: { tier: { inst: 'fmbell', octave: 0 }, thump: ['kick808', 'clap909'] },
  city: { tier: { inst: 'vibes', octave: 0 }, thump: ['kick', 'rim'] },
  jungle: { tier: { inst: 'marimba', octave: 0 }, thump: ['tumba', 'conga'] },
  sky: { tier: { inst: 'harp', octave: 0 }, thump: ['bodhran', 'kick'] },
  mine: { tier: { inst: 'musicbox', octave: 1 }, thump: ['tomlo', 'bodhran'] },
}
