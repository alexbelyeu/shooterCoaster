/** The fireworks' bus events, apart from `fireworks.ts` so `LevelAudio` doesn't put the park's show in the shared JS. */

/** Bus events: launch (a `FireworkLaunch` payload) as a rocket leaves its pad, burst (no payload). */
export const FIREWORK_LAUNCH_EVENT = 'firework:launch'
export const FIREWORK_BURST_EVENT = 'firework:burst'
/** Bus event: a burst at a point with no rocket before it (Ring the Bell's shells, #1368); its `Vec3` payload is read at once. */
export const FIREWORK_SHOW_EVENT = 'firework:show'

/** `firework:launch` payload: the rocket's flight in game seconds and the time scale it launched at. */
export interface FireworkLaunch {
  flightS: number
  timeScale: number
}
