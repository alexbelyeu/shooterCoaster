/**
 * Spotted! (#1404), level 7's surveillance net: every drone squad of a wave with a `spotter` hunts with one drone carrying
 * a searchlight. Its beam sweeps either side of the car (`surveillance.hot.ts`); once the rider has seen the squad and the
 * beam crosses the car, the spotter calls it (`hunting` → `spotted`), the beam locks on and a second later the whole
 * squad climbs out of the canyon (`fled`). Shoot the spotter while it is hunting and the squad goes `blind`: it never
 * flees, and each blind kill pays `BLIND`. When the boss falls, every squad still hunting or blind climbs out at once
 * (`bossFell`), so the boss win (`levels/bossWin.ts`) isn't held up by drones left in reach. A squad without a spotter keeps its drones' own timer (`DRONE_FLEE`).
 * Pure: no React, three.js or DOM.
 */
import { DRONE_FLEE, slipOffset, slipped, type SlipAway } from '@/entities/enemies/slipAway.hot'
import { BEAM, sweepYaw } from './surveillance.hot'

export type SquadState = 'hunting' | 'spotted' | 'fled' | 'blind'

export interface Squad {
  state: SquadState
  /** Game seconds the rider first had one of its drones in sight; -1 before. */
  seenAt: number
  /** When the spotter called the car, or the squad went blind; -1 before. */
  changedAt: number
  /** When the boss fell and the squad, still hunting or blind, began to climb out; -1 before. */
  leftAt: number
  /** The game second the spotter last looked, for a sweep that crossed the car between two frames. */
  lookedAt: number
  /** The sweep: radians either side of the bearing to the car, seconds a full sweep, and where it starts. */
  amp: number
  period: number
  phase: number
}

/**
 * `grace`: seconds after the rider first sees the squad before its beam can call the car (the sweep crosses it at most
 * half a period after). `delay`: from the call to the climb out, which then goes as `DRONE_FLEE` does.
 */
export const SPOTTER = { grace: 1.6, delay: 1 } as const

/** A spotted squad's climb out of the canyon: `DRONE_FLEE`'s, `SPOTTER.delay` after the call. */
const SPOTTED_FLEE: SlipAway = { ...DRONE_FLEE, linger: SPOTTER.delay }

/** A squad leaving when the boss falls: `DRONE_FLEE`'s climb, at once. */
const BOSS_FLEE: SlipAway = { ...DRONE_FLEE, linger: 0 }

/** A squad, its sweep seeded from `rng` (the run seed and its wave, so a Daily hunts the same for everyone). */
export function createSquad(rng: () => number): Squad {
  return {
    state: 'hunting',
    seenAt: -1,
    changedAt: -1,
    leftAt: -1,
    lookedAt: -1,
    amp: 0.45 + rng() * 0.2,
    period: 3.6 + rng() * 1.2,
    phase: rng() * Math.PI * 2,
  }
}

/** The beam's yaw off the car at `t`: sweeping while it hunts, locked on (0) once it has called the car. */
export function squadSweep(squad: Squad, t: number): number {
  return squad.state === 'hunting' ? sweepYaw(squad.amp, squad.period, squad.phase, t) : 0
}

/** One of its drones is in the rider's sight at `t`: the hunt starts (once). */
export function noteSeen(squad: Squad, t: number) {
  if (squad.seenAt < 0) squad.seenAt = t
}

/**
 * The spotter looks at `t`, its beam on the car or not (`beamOnCar`); a sweep that crossed the car since its last look
 * counts too, so a long frame never steps over it. True on the frame it calls the car: `hunting` → `spotted`.
 */
export function watch(squad: Squad, t: number, onCar: boolean): boolean {
  const before = squad.lookedAt
  squad.lookedAt = t
  if (squad.state !== 'hunting' || squad.leftAt >= 0 || squad.seenAt < 0 || t < squad.seenAt + SPOTTER.grace) return false
  const crossed = before >= 0 && Math.sign(squadSweep(squad, before)) !== Math.sign(squadSweep(squad, t))
  if (!onCar && !crossed && Math.abs(squadSweep(squad, t)) > BEAM.halfAngle) return false
  squad.state = 'spotted'
  squad.changedAt = t
  return true
}

/** Whether the spotter's lamp has yet to find the car: the city's trick (`biomes/city/trick.ts`). */
export function lampSeeking(squad: Squad): boolean {
  return squad.state === 'hunting'
}

/** The spotter is shot at `t`: a squad still hunting goes blind (true); one that has called the car flees all the same. */
export function spotterDown(squad: Squad, t: number): boolean {
  if (!lampSeeking(squad)) return false
  squad.state = 'blind'
  squad.changedAt = t
  return true
}

/**
 * How far a drone of the squad has climbed out at `t`: 0 while it stays, -1 once it is gone (the squad is then `fled`).
 * A spotted squad goes, and once the boss has fallen (`bossFell`) a hunting or blind one too, keeping its state.
 */
export function squadFlee(squad: Squad, t: number): number {
  if (squad.state === 'fled') return -1
  if (squad.leftAt >= 0) {
    const left = t - squad.leftAt
    return slipped(BOSS_FLEE, left) ? -1 : slipOffset(BOSS_FLEE, left)
  }
  if (squad.state !== 'spotted') return 0
  const age = t - squad.changedAt
  if (!slipped(SPOTTED_FLEE, age)) return slipOffset(SPOTTED_FLEE, age)
  squad.state = 'fled'
  return -1
}

/** Seconds since the squad went blind at `t`, or -1 while it isn't. */
export function blindAge(squad: Squad, t: number): number {
  return squad.state === 'blind' ? t - squad.changedAt : -1
}

/** The boss has fallen by `t`: a squad still hunting or blind starts its climb out (a spotted one is already going). */
export function bossFell(squad: Squad, t: number) {
  if (squad.leftAt < 0 && (squad.state === 'hunting' || squad.state === 'blind')) squad.leftAt = t
}
