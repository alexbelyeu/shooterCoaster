/** What a shot that misses kicks up (#2647): each world's own (`biomes/<world>/miss.ts`, in its chunk). */
import { layer, type DeathLayer, type DeathStyle, type ParticleShape } from './deathStyles'
import type { HeightFunction } from '@/utils/terrainNoise'

export interface WorldMiss {
  puff: DeathStyle
  /** Water, lava or cloud lying over the ground: its height now (-Infinity where there is none), and its own puff. */
  over?: { y: HeightFunction; puff: DeathStyle }
  /** Where a shot goes on through both, into open air: the hole in level 9's clouds. */
  open?: (x: number, z: number) => boolean
  /** What a shot meets where that isn't the terrain as drawn: the gym's mats and its walls. */
  ground?: HeightFunction
}

/** A soft breath of `dust` and a few `bits` thrown up: no flash and no glow, so it never reads as a hit. */
export const missPuff = (dust: readonly string[], shape: ParticleShape, bits: readonly string[], more?: Partial<DeathLayer>): DeathStyle => ({
  layers: [
    layer({ shape: 'dust', count: 6, colors: dust, speed: [4, 14], up: 12, size: 8, spin: 1, hold: 0.3 }),
    layer({ shape, count: 8, colors: bits, speed: [6, 22], up: 34, drag: 0.8, gravity: 90, size: 1.8, spin: 8, hold: 0.6, ...more }),
  ],
  lifetime: 0.8, scale: 1, lift: 3, sound: 'pop',
})

/** Its size `d` units from the rider: a near puff stays small, a far one still shows on a phone. */
export const missScale = (d: number): number => Math.min(3, Math.max(0.6, d / 100))
