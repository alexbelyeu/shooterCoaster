import type { DarkSectionSpec } from '@/types/level'
import { smoothstep } from '@/utils/ease'

/**
 * Dark sections (#752): how dark the ride is at track parameter `t`, 0 in the light to 1 once a section's `ramp` past its
 * start, easing back to 0 at its end (smoothstep). Read each frame by `DarkSections`, which dims the level's light and fog by it.
 */
export function darkSectionDepth(sections: readonly DarkSectionSpec[] | undefined, t: number): number {
  const s = darkSectionAt(sections, t)
  if (!s) return 0
  return smoothstep(Math.min(t - s.from, s.to - t) / Math.max(s.ramp, 1e-6)) * (s.gated ? DARK_GATE.value : 1)
}

/** The dark section the ride is in at track parameter `t`, if any. */
export function darkSectionAt(sections: readonly DarkSectionSpec[] | undefined, t: number): DarkSectionSpec | undefined {
  if (!sections) return undefined
  for (let i = 0; i < sections.length; i++) if (t >= sections[i].from && t <= sections[i].to) return sections[i]
  return undefined
}

/**
 * The ride's darkness this frame, 0..1: a shader uniform `DarkSections` sets and lit surfaces read (the gym's blacklight holds).
 * `lightning` is how far lightning lifts the dark this frame, set by what throws it (level 9's storm, #2100, `sky/stormLightning.ts`):
 * `DarkSections` lifts the light by 1 + it and eases the fog a fifth of it toward the hemisphere's dark glow. 0 changes nothing.
 */
export const DARKNESS = { value: 0, lightning: 0 }

/**
 * How lit the dark is this frame, 0..1, by a light the rider lets in (level 2's sun mirror, #1362) or a mine with its power on (level 10's Day Shift, #2769); each sets it: `DarkSections`
 * eases its dim toward a sunlit gold by it. 0 (never lit) leaves every dark section as dark as it is built.
 */
export const DARK_LIT = { value: 0 }

/**
 * How far a `gated` dark section is in force this frame, 0..1, set by what makes it dark (level 8's Temple Guardian, its head
 * down across the rails, #1419). 0 (nothing there) leaves a gated section lit; ungated sections ignore it.
 */
export const DARK_GATE = { value: 0 }

export const FLASH_POP_SECONDS = 0.11
export const FLASH_RISE_SECONDS = 0.1

/**
 * The dark-section muzzle flash's light, 0..1: a `FLASH_POP_SECONDS` pop per shot, or with `fade` (#2029) an ease up over
 * `FLASH_RISE_SECONDS` and out over `fade`, so a held trigger holds a glow rather than strobing the floor at the blaster's rate.
 */
export function stepFlash(level: number, sinceShot: number, delta: number, fade?: number): number {
  if (!fade) return Math.max(0, 1 - sinceShot / FLASH_POP_SECONDS)
  if (sinceShot < FLASH_RISE_SECONDS) return Math.min(1, level + delta / FLASH_RISE_SECONDS)
  return Math.max(0, level - delta / fade)
}
