/** Each world's SFX colour (#1445, #1447): pure data, apart from `sfxDesign.ts` so it loads with the arcade bake, not at startup. */
import type { BiomeType } from '@/types/level'

/** The base gun's voicing per world (#1445): its transient and body; the pickup guns keep their own body under the world's transient. */
export type GunVoice = 'blaster' | 'sixgun' | 'bubble' | 'icicle' | 'forge' | 'rubber' | 'lofi' | 'blowpipe' | 'flintlock' | 'pickaxe'
export type HitVoice = 'tink' | 'ricochet' | 'plip' | 'glass' | 'clank' | 'smack' | 'rimtick' | 'woodblock' | 'rope' | 'stone'
/** Layered over every kill family's body (`KILL_SOUNDS`): the family says what the enemy was, the accent where it died. */
export type KillAccent = 'prize' | 'twang' | 'dubThrow' | 'iceCrack' | 'anvil' | 'rep' | 'vinyl' | 'logDrum' | 'shipBell' | 'clink'
/** The world's cue set (#1447, `arcade/cues.ts`): its wave tell, FRENZY sting and lift, boss arrival / hit / defeat, pickup and stars. */
export type CueVoice = 'fanfare' | 'standoff' | 'dub' | 'waltz' | 'forge' | 'aerobics' | 'noir' | 'ensemble' | 'shanty' | 'lullaby'

export interface SfxColour {
  gun: GunVoice
  hit: HitVoice
  kill: KillAccent
  /** The score instrument the 5× payout runs up the key on from `octave`; the 3× ring is an octave above it. */
  tier: { inst: string; octave: number }
  /** The 2× thump's two drums (score drums). */
  thump: readonly [string, string]
  cue: CueVoice
}

/** Each world's guns, hits, kills and cues take the SFX colour of its brief in `docs/audio/SOUND-BIBLE.md` (#1430). */
export const SFX_COLOUR: Record<BiomeType, SfxColour> = {
  // Carnival bells and a prize-counter ding.
  themePark: { gun: 'blaster', hit: 'tink', kill: 'prize', tier: { inst: 'glock', octave: 1 }, thump: ['kick', 'tomlo'], cue: 'fanfare' },
  // Dry and sharp: a six-gun crack with a ricochet whine, a twang pluck in the key.
  desert: { gun: 'sixgun', hit: 'ricochet', kill: 'twang', tier: { inst: 'banjo', octave: 1 }, thump: ['kick', 'block'], cue: 'standoff' },
  // Wooden splashes, bubbles, a rim click thrown into the echo on the sixteenth.
  ocean: { gun: 'bubble', hit: 'plip', kill: 'dubThrow', tier: { inst: 'steeldrum', octave: 0 }, thump: ['kick808', 'rim'], cue: 'dub' },
  // Ice cracking and glass pitched to the celesta; almost no low end.
  arctic: { gun: 'icicle', hit: 'glass', kill: 'iceCrack', tier: { inst: 'celesta', octave: 1 }, thump: ['tommid', 'tri'], cue: 'waltz' },
  // Anvil clangs and steam hiss on a heavy, gritty gun.
  volcanic: { gun: 'forge', hit: 'clank', kill: 'anvil', tier: { inst: 'bell', octave: 0 }, thump: ['bigkick', 'tomlo'], cue: 'forge' },
  // Chalk and rubber: a gated-snare thwack and a cowbell ping, each kill a rep.
  gym: { gun: 'rubber', hit: 'smack', kill: 'rep', tier: { inst: 'fmbell', octave: 0 }, thump: ['kick808', 'clap909'], cue: 'aerobics' },
  // A crushed, filtered kit: a rimshot snap and a vinyl-crackle glitch.
  city: { gun: 'lofi', hit: 'rimtick', kill: 'vinyl', tier: { inst: 'vibes', octave: 0 }, thump: ['kick', 'rim'], cue: 'noir' },
  // Wooden knocks: a blowpipe, a block, a log drum in the key.
  jungle: { gun: 'blowpipe', hit: 'woodblock', kill: 'logDrum', tier: { inst: 'marimba', octave: 0 }, thump: ['tumba', 'conga'], cue: 'ensemble' },
  // A flintlock on deck: a ship's bell and a sail snap.
  sky: { gun: 'flintlock', hit: 'rope', kill: 'shipBell', tier: { inst: 'harp', octave: 0 }, thump: ['bodhran', 'kick'], cue: 'shanty' },
  // Ore clank and rock dust: a pickaxe clink, bone rattles and a ghostly whoosh.
  mine: { gun: 'pickaxe', hit: 'stone', kill: 'clink', tier: { inst: 'musicbox', octave: 1 }, thump: ['tomlo', 'bodhran'], cue: 'lullaby' },
}
