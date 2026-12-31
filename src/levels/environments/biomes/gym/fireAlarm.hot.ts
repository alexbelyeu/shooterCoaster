/**
 * Level 6's fire alarm (#1392), pure: its timeline on level time. The Flame's smoke gathers under the trusses from the
 * start; the alarm goes as the car stops on the Shield for the auto-belay drop (`ALARM_AT`, the ride plan's stop,
 * pinned by `fireAlarm.test.ts`): the house lights go down and the white emergency lamps come on, the beacons pulse, the exit signs light up and the
 * sprinklers open as the car falls into the pit. `FireAlarm` draws it and sounds the bell and the rain's hiss; the
 * Flame reads `FIRE_RAIN`; the climbers read `FIRE_ALARM` to lower off and leave (`Climber`), the
 * lanternflies to crawl, grounded (`Lanternfly`).
 */
import { smoothstep } from '@/utils/ease'

/** The level second the car stops on the Shield's top (the drop track's stop in the ride's plan). */
export const ALARM_AT = 28.5
export const ALARM_LABEL = 'Everybody Out!'

/**
 * The alarm's second while the gym's world is mounted (`FireAlarm` sets it), `Infinity` when nothing sounds one: the
 * dev pages draw climbers with no hall round them.
 */
export const FIRE_ALARM = { at: Number.POSITIVE_INFINITY }

/** The sprinklers' rain (`AlarmState.rain`) as a shared shader uniform: `FireAlarm` sets it each frame, 0 when unmounted. */
export const FIRE_RAIN = { value: 0 }

/** The smoke's share at GO and the second it is all gathered; once the rain is on it thins to `rained` over `clear` s. */
const SMOKE = { start: 0.35, full: 24, rained: 0.5, clear: 6 } as const
/** The light fittings' and windows' glow in the alarm, and the seconds the lights take to change over. */
export const ALARM_LIGHTS = 0.6
const LIGHTS_FADE = 1
/** Beacon pulses a second: slow, under the 3 a second photosensitivity limit by far (RIDE-KIT rule 8). */
export const BEACON_HZ = 0.8
/** Seconds from the alarm to the sprinklers opening (the car falls as they do) and to them running full. */
const SPRINKLERS = { delay: 0.6, open: 1.5 } as const
/** Seconds from the alarm until the lanternflies are grounded, wings shut by the rain (#1475): half of it falling. */
export const GROUNDED_AFTER = SPRINKLERS.delay + SPRINKLERS.open / 2
/** Seconds after the alarm the shutters roll down over the high windows and back up, as the car dives from them, and how long each takes. */
export const SHUTTERS = { down: 0.1, up: 4.1, roll: 0.9 } as const
/** Seconds after the alarm the next fire engines' headlights shine in over the Medusa on a Night Ride (#3167): two short passes, the second `again` seconds after the first, as one long one left a picture held over 4.5 s on either side (#3241). */
export const LATER_ENGINES = { down: 12.6, up: 15.4, roll: 0.9, again: 7.6 } as const
/** The exit signs are always lit; the alarm turns them up. */
const SIGNS_IDLE = 0.35

export interface AlarmState {
  /** 0..1: how thick the smoke under the trusses is. */
  smoke: number
  /** 0 before the alarm, 1 once it sounds. */
  alarm: number
  /** The light fittings' and windows' glow, 1 = on. */
  lights: number
  /** 0..1: the white emergency lamps, up as the house lights go down. */
  emergency: number
  /** 0..1: the beacons' glow, a soft pulse from dark. */
  beacon: number
  /** 0..1: the sprinklers' rain. */
  rain: number
  /** 0..1: how far the shutters are down over the high windows; after hours, the first fire engine's headlights across them (`headlightsGlsl`). */
  shutters: number
  /** 0..1: the later engines' headlights, across the windows and up on the roof (`roofBeamFragment`); drawn after hours only. */
  roofBeam: number
  /** 0..1: the exit signs' glow. */
  signs: number
}

// eslint-disable-next-line sc/no-hot-path-alloc -- once per mount, not per frame
export const newAlarmState = (): AlarmState => ({ smoke: 0, alarm: 0, lights: 1, emergency: 0, beacon: 0, rain: 0, shutters: 0, roofBeam: 0, signs: SIGNS_IDLE })

const pass = (since: number, { down, up, roll }: { down: number; up: number; roll: number }) => smoothstep((since - down) / roll) - smoothstep((since - up) / roll)

/** The alarm at level second `t`, into `out`. */
export function fireAlarm(t: number, out: AlarmState): AlarmState {
  const since = t - ALARM_AT
  const gathered = SMOKE.start + (1 - SMOKE.start) * smoothstep(t / SMOKE.full)
  out.rain = smoothstep((since - SPRINKLERS.delay) / SPRINKLERS.open)
  out.smoke = gathered + (SMOKE.rained - gathered) * smoothstep((since - SPRINKLERS.delay) / SMOKE.clear)
  out.alarm = since >= 0 ? 1 : 0
  out.emergency = smoothstep(since / LIGHTS_FADE)
  out.lights = 1 - (1 - ALARM_LIGHTS) * out.emergency
  out.beacon = out.alarm * (0.5 - 0.5 * Math.cos(2 * Math.PI * BEACON_HZ * since))
  out.shutters = pass(since, SHUTTERS)
  out.roofBeam = pass(since, LATER_ENGINES) + pass(since - LATER_ENGINES.again, LATER_ENGINES)
  out.signs = SIGNS_IDLE + (1 - SIGNS_IDLE) * out.alarm
  return out
}
