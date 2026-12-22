/**
 * Tells a load that has stopped from one that is only slow (#2254). It counts the frames' time since the load last moved
 * (`core/loadProgress.ts` `loadMoves`: any stage's report, or a beat from work that has no share of the bar), so a slow
 * machine that keeps moving is never flagged, however long the whole load takes.
 */
import type { LoadStage } from './loadProgress'

/**
 * How long each stage may stand still. The longest a healthy load did, on a 2-core software renderer at 4x CPU throttle
 * or a 50 KB/s network (#2254): a chunk 2.8 s, the scene's mount 5.6 s, the shaders 1.4 s, the audio 17 s (its bake is
 * one offline render that reports nothing until it ends). A chunk gets the most room over that: networks get far worse.
 */
export const STALL_MS: Record<LoadStage, number> = { chunk: 30_000, scene: 20_000, shaders: 20_000, audio: 25_000 }

/** The most one frame counts: a background tab's pause, or one long compile, is a single frame however long it took. */
const MAX_FRAME_MS = 1000

export interface LoadWatchdog {
  lastAt: number | null
  lastMoves: number
  stillMs: number
}

export const createLoadWatchdog = (): LoadWatchdog => ({ lastAt: null, lastMoves: -1, stillMs: 0 })

/** Once a frame: `stage`, the one the load waits on, if it has stopped moving for longer than it may. */
export function stalledStage(dog: LoadWatchdog, now: number, moves: number, stage: LoadStage): LoadStage | null {
  const frameMs = dog.lastAt === null ? 0 : Math.min(now - dog.lastAt, MAX_FRAME_MS)
  dog.stillMs = moves === dog.lastMoves ? dog.stillMs + frameMs : 0
  dog.lastAt = now
  dog.lastMoves = moves
  return dog.stillMs >= STALL_MS[stage] ? stage : null
}
