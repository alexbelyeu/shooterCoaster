import type * as THREE from 'three'
import type { Champion, ChampionState } from './champion'

/** Seconds a champion takes to arrive, and to go down or leave (`Champion.exit`). */
export const CHAMPION_ENTER = 0.7
export const CHAMPION_EXIT = 1.6
/** Its path's points, seconds apart. */
export const PATH_STEP = 0.1
const JOLT = 0.25

/** Whether target `i`, with `hp[i]` hits left, takes one now; `false` for a shield, undefined for no target at all. */
export function takesHit(champion: Pick<Champion, 'open'>, hp: readonly number[], state: ChampionState, i: number): boolean | undefined {
  return state.age < 0 || state.end >= 0 || hp[i] <= 0 ? undefined : (champion.open?.(state.age) ?? true)
}

/** Moves the fight on to second `age`. */
export function tickFight(champion: Pick<Champion, 'seconds' | 'exit' | 'tempo'>, hp: readonly number[], state: ChampionState, age: number): void {
  const dt = age - state.age
  state.age = age
  state.phase += dt * (1 + champion.tempo * (1 - state.left))
  state.jolt = Math.max(0, state.jolt - dt / JOLT)
  for (let i = 0; i < hp.length; i++) if (state.out[i] >= 0) state.out[i] += dt
  if (state.end >= 0) state.end += dt
  else if (age >= champion.seconds) state.end = 0
  if (state.beaten) state.fall = state.end
  state.away = Math.min(1, Math.max(0, -age / CHAMPION_ENTER, state.beaten ? 0 : state.end / (champion.exit ?? CHAMPION_EXIT)))
}

/** The path's point at fight second `age`. */
export function pathAt(path: readonly THREE.Vector3[], age: number, out: THREE.Vector3): THREE.Vector3 {
  const f = Math.min(path.length - 1.001, Math.max(0, (age + CHAMPION_ENTER) / PATH_STEP))
  const i = Math.floor(f)
  return out.lerpVectors(path[i], path[i + 1], f - i)
}
