/** The Hall of Mirrors' funhouse warps (#2102). Pure; apart from `mirrorMaze.ts`, which the shared spawner loads, so it stays in level 1's world chunk. */
/**
 * Each pair of panels' funhouse warp, round the tube in turn (#2102): `stretch` scales what the glass shows up it (a tall
 * mirror, a squat one, a true one), `wobble` bends it side to side, as a share of the glass's half width.
 */
const WARPS = [
  { stretch: 1.35, wobble: 0.04 },
  { stretch: 0.72, wobble: 0.04 },
  { stretch: 1, wobble: 0.16 },
] as const

/** The warp of the `pair`th pair of panels down the tube (`mirrorPanels` lists them a pair at a time). */
export function panelWarp(pair: number): { stretch: number; wobble: number } {
  return WARPS[((pair % WARPS.length) + WARPS.length) % WARPS.length]
}
