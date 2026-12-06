import { BALLOON_SPLIT } from './balloonSplit'
import type { KillBonus } from './killPop'

const BUNCH: KillBonus = { points: BALLOON_SPLIT.bunch, label: BALLOON_SPLIT.label }

/** The bonus for a bunch's `caught`th loose balloon shot: the bunch's, once all of it is caught. */
export function bunchBonus(caught: number): KillBonus | null {
  return caught === BALLOON_SPLIT.loose ? BUNCH : null
}
