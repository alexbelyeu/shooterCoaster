/**
 * What the loading screen (#674) waits on, reported by the parts doing the work: the level's lazy chunks
 * (`canvas/loadLevelScene.ts`: the level core and its world), its scene's mount, the shader warm-up (`canvas/ShaderWarmup.tsx`) and the audio
 * (`canvas/LevelAudio.tsx`: the bake of the SFX a ride opens with and its score started). Reports carry the level they are for, so
 * a level being left can't fill the next one's bar.
 */

export type LoadStage = 'chunk' | 'scene' | 'shaders' | 'audio'

/** Each stage's share of the bar, roughly its share of the wait on a slow device. */
const WEIGHTS: Record<LoadStage, number> = { chunk: 0.15, scene: 0.1, shaders: 0.6, audio: 0.15 }
const STAGES = Object.keys(WEIGHTS) as LoadStage[]

let level: string | null = null
/** Goes up each time the load moves: `core/loadWatchdog.ts` tells a stalled load from a slow one by it. */
let moves = 0
const done: Record<LoadStage, number> = { chunk: 0, scene: 0, shaders: 0, audio: 0 }
/** Counts as done while set: audio that is locked, or so late the ride starts without it. */
let skipped: LoadStage | undefined

/** A new level starts loading: every stage back to 0. */
export function resetLoad(levelId: string | null): void {
  level = levelId
  skipped = undefined
  for (const stage of STAGES) done[stage] = 0
}

/**
 * `levelId`'s scene unmounted (`canvas/ShaderWarmup.tsx`): its stages back to 0, so a new start of the same level
 * waits for the remounted scene to report them again. A level that is no longer the loading one is left alone.
 */
export function unloadLevel(levelId: string | null): void {
  if (levelId === level) resetLoad(levelId)
}

/** `stage` of `levelId` is `fraction` (0–1) done; a bar never goes back, and a report for another level is dropped. */
export function reportLoad(levelId: string | null, stage: LoadStage, fraction: number): void {
  if (levelId !== level) return
  const next = Math.min(Math.max(fraction, 0), 1)
  if (next <= done[stage]) return
  done[stage] = next
  moves++
}

/** `levelId`'s load moved in a way the bar doesn't show: one of a stage's chunks in, one more program linked. */
export function beatLoad(levelId: string | null): void {
  if (levelId === level) moves++
}

export const loadMoves = (): number => moves

export function skipStage(stage: LoadStage | undefined): void {
  skipped = stage
}

/**
 * The stage the loading screen waits on, and the one an abandon there reports (`app/analyticsEvents.ts`): the first not
 * done, or null once only the level's first frames are left to draw.
 */
export function pendingStage(sceneReady: boolean): LoadStage | null {
  return STAGES.find((stage) => stage !== skipped && done[stage] < 1) ?? (sceneReady ? null : 'shaders')
}

/** How far a stage of the loading level has got (0–1). */
export function loadStage(stage: LoadStage): number {
  return done[stage]
}

/** The bar: the stages' weighted progress, 0–1. */
export function loadFraction(): number {
  let sum = 0
  for (const stage of STAGES) sum += WEIGHTS[stage] * (stage === skipped ? 1 : done[stage])
  return sum
}
