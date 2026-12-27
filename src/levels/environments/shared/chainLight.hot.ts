import { milestoneRank } from '@/combat/comboMilestones'
import { feedbackSeconds } from '@/testing/e2eState'

/** What a world does while a long chain lives (#2619, `World.chainLight`): `BiomeEnvironment` steps it, and the world's own shaders read `lit`. */
export interface ChainLight {
  /** How lit the world is now: a uniform, 0 with no chain. */
  lit: { value: number }
  /** What `lit` builds to below 25 links (0), then at each milestone (`comboMilestones.ts`: 25, 50, 75, 100). */
  at: readonly [none: 0, m25: number, m50: number, m75: number, m100: number]
}

/** Seconds from dark to the 100's light, and from there back to dark once the chain breaks. */
export const CHAIN_LIGHT = { riseS: 4, fallS: 0.9 } as const

/** Moves `light` over a frame of `delta` seconds toward what a chain of `count` links earns. */
export function stepChainLight({ lit, at }: ChainLight, count: number, delta: number): void {
  const dt = feedbackSeconds(delta)
  const to = at[milestoneRank(count)]
  const from = lit.value
  lit.value = from < to ? Math.min(to, from + (at[4] / CHAIN_LIGHT.riseS) * dt) : Math.max(to, from - (at[4] / CHAIN_LIGHT.fallS) * dt)
}
