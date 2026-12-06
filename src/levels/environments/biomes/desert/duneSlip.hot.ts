import type { SlipSpec } from '@/entities/spawning/slipSpec'
import { DUNE_SLIP, RUN, placeOnSlip, slideHalfWidth, slipSlots, type SlipSite } from './duneSlip'

/** The slide's front `age` game seconds after the hit, as `u` down the dune's frame: -1 until the cornice breaks away, then crest (0) to fan end (`RUN`), slowing as it runs out. */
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

/**
 * The slip wave's members' target ids, set by the spawner when it places them (`EnemySpawner`). The slide buries only
 * these: a boss weak point or a neighbouring wave's scorpion inside the fan is no target of it (#1553).
 */
export const SLIP_PACK = new Set<string>()

/** The desert's dune slip as the spawner sees it (`BiomeDefinition.slip`). */
export const DESERT_SLIP: SlipSpec = { slots: slipSlots, place: placeOnSlip, pack: SLIP_PACK }

/** Whether the slide, its front at `front`, buries target `id` at (x, y, z) over ground `groundY`: a slip pack member under the sand. */
export function slideBuries(site: SlipSite, front: number, id: string, x: number, y: number, z: number, groundY: number): boolean {
  return SLIP_PACK.has(id) && buries(site, front, x, y, z, groundY)
}

/** Set while the slide buries a target (`DuneSlip.tsx` around its `processHit`): the scorpion's kill asks it for `BURIED`'s bonus. */
export const SLIP_BURIAL = { on: false }
