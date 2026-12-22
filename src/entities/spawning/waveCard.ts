import type { EnemyWave } from '@/types/level'

/** How a `wave:incoming` / `wave:announce` shows: the show card, or a small line under the Barker's board. An event without one gets the card. */
export type WaveCardSize = 'card' | 'line'

/** Seconds a name is up, its fade out included. The card's leaves a slow frame or two of room under the 1.8 s limit (#2285). */
export const WAVE_CARD_SECONDS: Record<WaveCardSize, number> = { card: 1.7, line: 1.2 }

/** The wave fields that make a wave a set piece. Rides' everyday variants (`echo`, `spotter`, `wakes`, `perch`, `roost`, `tunnel`) are not. */
const SET_PIECES = ['weather', 'surf', 'slip', 'spill', 'breakOut', 'bridge', 'shoal', 'releasedBy', 'darkFloor', 'pads'] as const satisfies readonly (keyof EnemyWave)[]

/** Wave `i` gets the card when it is a set piece or its label is the level's first for that enemy; a repeat gets the line (#2285). */
export function waveCardSize(waves: readonly EnemyWave[], i: number): WaveCardSize {
  const wave = waves[i]
  if (SET_PIECES.some((key) => wave[key])) return 'card'
  return waves.findIndex((w) => w.waveLabel && w.type === wave.type) === i ? 'card' : 'line'
}
