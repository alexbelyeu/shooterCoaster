import { FANFARE, type CueSet } from '@/audio/arcade/cues'

/**
 * __NAME__'s cue set (#1447): level 1's `FANFARE` until its brief in SOUND-BIBLE.md "World briefs" is drawn. The drawn set plays the
 * world's score instruments in its key, with no other world's voicing of any cue (`cues.test.ts`, which lets this placeholder through);
 * each cue is handed a `Band` of players, as in `biomes/gym/cues.ts`.
 */
export const cues: CueSet = FANFARE
