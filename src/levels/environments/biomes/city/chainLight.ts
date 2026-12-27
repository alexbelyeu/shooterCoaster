import type { ChainLight } from '../../shared/chainLight.hot'
import { audioNow, isAudioReady } from '@/audio/AudioEngine'
import { scrimPlayer } from '@/audio/musicEngine'
import { levelStepped } from '@/testing/e2eState'
import { prefersReducedMotion } from '@/ui/reducedMotion'

/** A long chain sets the towers' windows dancing, level meters up every face: how much of its height a bar reaches. */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 0.25, 0.5, 0.75, 1] }

/** The beat the bars dance on, 0 to 2: each swings once in two beats, so none blinks. */
export const DANCE = { value: 0 }

/** Used while no score plays, seconds a beat. */
const BEAT_S = 0.5

/** Moves `DANCE` by `dt` seconds, drawn onto the score's own beat while it plays; still under reduced motion. A stepped level (a test) keeps `BEAT_S`: the score runs on the audio clock. */
export function stepDance(dt: number): void {
  if (prefersReducedMotion()) return
  const grid = isAudioReady() && !levelStepped() ? scrimPlayer()?.musicGrid() : null
  let beat = DANCE.value + dt / (grid?.beatS ?? BEAT_S)
  if (grid) {
    const off = (audioNow() - grid.origin) / grid.beatS - beat
    beat += (off - 2 * Math.round(off / 2)) * Math.min(1, 3 * dt)
  }
  DANCE.value = beat - 2 * Math.floor(beat / 2)
}
