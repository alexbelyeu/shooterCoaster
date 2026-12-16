/**
 * The ride's drag slot (#1415). `CoasterCamera` asks it each step how many frames of ride to take: a world that snags
 * the car (level 8's creepers, `jungle/snags.hot.ts`) installs its own while it is mounted, and so does the Medusa,
 * whose broken stare frees the car from its crawl (`gym/stoneCrawl.hot.ts`, #1627). Nothing installed, the ride
 * is untouched. A slot rather than an import keeps the snag maths in the jungle's chunk, out of shared JS.
 */
export interface RideDragSource {
  /** Frames (60 a second) of ride to take for `frames` of level time, the ride at its plan second `time`. */
  frames(frames: number, time: number): number
  lost(): number
}

let source: RideDragSource | null = null

export function installRideDrag(s: RideDragSource | null): void {
  source = s
}

export const draggedFrames = (frames: number, time: number): number => (source ? source.frames(frames, time) : frames)
export const rideDragLost = (): number => source?.lost() ?? 0
