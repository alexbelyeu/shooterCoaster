/** What is thrown or surges at the rider: a drake's flung lava bomb, a brute's thrown snowman, the Yeti's snowballs, the Magma Titan's surge. */
export type HazardKind = 'drake' | 'snowman' | 'snowball' | 'surge'

/** The kinds that have reached the rider this run. */
const met = new Set<HazardKind>()

/** Counts a hit by `kind`; true on the run's first, which shows what the hazard does and spares the chain (#3091). */
export function firstHazardHit(kind: HazardKind): boolean {
  if (met.has(kind)) return false
  met.add(kind)
  return true
}

export function resetHazardHits(): void {
  met.clear()
}
