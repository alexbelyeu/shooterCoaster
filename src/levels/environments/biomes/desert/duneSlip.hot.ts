import { DUNE_SLIP, RUN, slideHalfWidth, type SlipSite } from './duneSlip'

/**
 * The slide's front `age` game seconds after the hit, as `u` down the dune's frame (`duneSlip.ts`): -1 until the cornice
 * breaks away (and when never hit), then from the crest (0) to the fan's end (`RUN`), fast down the face and slowing out
 * over the run-out like water running out of push. Called every frame by `DuneSlip.tsx`.
 */
export function slideFront(age: number): number {
  const t = (age - DUNE_SLIP.breakS) / DUNE_SLIP.runS
  if (age < 0 || t < 0) return -1
  if (t >= 1) return RUN
  return RUN * (1 - (1 - t) ** 2.2)
}

/** Whether a target at (x, y, z), the ground under it at `groundY`, is under the sand once the front has reached `front`. */
export function buries(site: SlipSite, front: number, x: number, y: number, z: number, groundY: number): boolean {
  if (front < 0 || y - groundY > DUNE_SLIP.buryHeight) return false
  const dx = x - site.x
  const dz = z - site.z
  const u = dx * site.fx + dz * site.fz
  if (u < 0 || u > front) return false
  return Math.abs(dz * site.fx - dx * site.fz) <= slideHalfWidth(u)
}

/** The crack can be shot from the slip wave's start for `DUNE_SLIP.openS` (level seconds). */
export function slipOpen(levelTime: number, site: SlipSite): boolean {
  return levelTime >= site.at && levelTime < site.at + DUNE_SLIP.openS
}

/** Set while the slide buries a target (`DuneSlip.tsx` around its `processHit`): the scorpion's kill asks it for `BURIED`'s bonus. */
export const SLIP_BURIAL = { on: false }
