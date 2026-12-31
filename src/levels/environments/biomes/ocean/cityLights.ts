import { smoothstep } from '@/utils/ease'
import { ROGUE_WAVE } from './rogueWave.hot'

/** How far the Sunken City's lights are up, 0..1, `tau` seconds from the Rogue Wave's crest: they climb as it falls open, over its lip. */
export function cityLit(tau: number): number {
  return smoothstep((tau - ROGUE_WAVE.openFrom) / (ROGUE_WAVE.openTo - ROGUE_WAVE.openFrom))
}
