/**
 * The ride's drag slot (#1415). `CoasterCamera` asks it each step how many frames of ride to take: a world that snags
 * the car (level 8's creepers, `jungle/snags.hot.ts`) installs its own while it is mounted. Nothing installed, the ride
 * is untouched. A slot rather than an import keeps the snag maths in the jungle's chunk, out of shared JS.
 */
export interface RideDragSource {
  frames(frames: number): number
  lost(): number
}

let source: RideDragSource | null = null

export function installRideDrag(s: RideDragSource | null): void {
  source = s
}

export const draggedFrames = (frames: number): number => (source ? source.frames(frames) : frames)
export const rideDragLost = (): number => source?.lost() ?? 0
