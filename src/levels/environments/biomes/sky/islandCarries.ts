import type { Island } from './skyLayout'

// The islands the Kite Fortress carries off in level 9's finale (#1531): the sky's Features picks them (`carriedIslands`) and
// lists them here, drawing each in its place until it is taken; the boss takes carry n's island as that carry's grab starts.
// Taken stays taken for the rest of the run: the boss mounts once per run and puts them all back.

const islands: Island[] = []
const taken: boolean[] = []
let version = 0

/** The islands on show the finale's carries take, in carry order, all in place; none when the level has no carries. */
export function setCarriedIslands(list: readonly Island[]): void {
  islands.length = 0
  islands.push(...list)
  putIslandsBack()
}

/** Carry `n`'s island, if it has one (a carry past the last tears a rock from under the clouds). */
export function carriedIsland(n: number): Island | undefined {
  return islands[n]
}

export function islandTaken(n: number): boolean {
  return taken[n] === true
}

/** Carry `n` tears its island away. */
export function takeIsland(n: number): void {
  if (n >= islands.length || taken[n]) return
  taken[n] = true
  version++
}

/** Every island back in its place: a new run. */
export function putIslandsBack(): void {
  taken.length = 0
  for (let n = 0; n < islands.length; n++) taken.push(false)
  version++
}

/** Goes up whenever an island is taken or put back, so a drawer redraws only then. */
export function carriesVersion(): number {
  return version
}
