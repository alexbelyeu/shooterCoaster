/**
 * The Mine Wyrm's blind face (#2722), a row per part of `WyrmFace`: its rest, then what `listen`, `strike`, `hurt` and `heart` add.
 * Pitches are in radians, + nose down; the brow's middle stands out past its ends, so pitched down it scowls head-on.
 */
const LOOKS = [
  [0.3, -0.45, 0.25, -0.4, 0],
  [0.1, -0.25, 0.4, 0.2, 0],
  [0, 0.3, -0.45, -0.3, 0],
  [0.35, 0, 0, 0, 0.7],
] as const

/** Its brow's, jaw's and ears' pitch and its throat's light. */
export type WyrmFace = [brow: number, jaw: number, ears: number, throat: number]

const LOOK_TAU = 0.1
/** How long a hit makes it wince. */
export const WINCE_S = 0.18
/** The `heart` of a slain Wyrm: its throat goes dark. */
export const HEART_OUT = -0.5

/** Moves `face` towards the look of `listen`, `strike`, `hurt` and `heart`, each 0..1. */
export function wearFace(face: WyrmFace, dt: number, listen: number, strike: number, hurt: number, heart: number): void {
  const k = 1 - Math.exp(-dt / LOOK_TAU)
  for (let i = 0; i < face.length; i++) {
    const l = LOOKS[i]
    face[i] += (l[0] + l[1] * listen + l[2] * strike + l[3] * hurt + l[4] * heart - face[i]) * k
  }
}
