/** Boss rules, pure: only the lowest phase with a live weak point is exposed; all destroyed = defeated. */

export interface WeakPointSpec {
  id: string
  radius: number
  offset: readonly [number, number, number]
  hp: number
  score: number
  phase: number
  /** Shut for now (`retracted`) in its phase, it still takes a shot nothing else on its path does, which glances off (#1889). */
  glances?: boolean
  /** Worn out late in the run, so a slow gun brings its boss down too (`wornHarm`, #3358). */
  worn?: WornOut
}

/** With `lastS` or less of the run's level time to go, each hit takes `harm` hit points instead of one. */
export interface WornOut {
  lastS: number
  harm: number
}

/**
 * What a hit takes off a part with `left` s of the run's level time to go (#3358). The clock alone decides, the same for
 * everyone, and `hitScore` pays such a hit as one hit point: what the wear took wasn't shot.
 */
export const wornHarm = (worn: WornOut | undefined, left: number) => (worn && left <= worn.lastS ? worn.harm : 1)

export interface BossSpec {
  name: string
  /**
   * Shown as a `wave:incoming` this long before the boss arrives. `event` (with `eventArg`) goes on the bus with it, the
   * way level 5's plug sends `eruption:start` when it blows: the world's part of the tell (BossSpawner emits it).
   */
  tell: { seconds: number; label: string; event?: string; eventArg?: number }
  reward: number
  weakPoints: readonly WeakPointSpec[]
  /** Optional bonus kills it throws (the Yeti's snowballs): left out of `maxScore`, counted in the server's score limits. */
  projectiles?: { score: number; max: number }
  /**
   * Arrives at a point on the track, not at its `at` seconds (#1145): kills before it slow the ride (FRENZY, the last
   * kill's slow-mo) but not the level timer, so a timed arrival met the rider up to ~1.5 s of track apart from run to run,
   * and it fought on other ridges into a blind turn or clear of it. The point is where the ride is `RIDE_ARRIVAL_LEAD_S`
   * before `at` at full speed; the tell keys to the track the same way.
   */
  arriveOnRide?: boolean
  /**
   * Its defeat ends the run (#1498): `run:cleared` goes out at the kill whatever is still up, and the results follow
   * `BOSS_KILL_HOLD_SECONDS` later (`bossWin.ts`). Level 9's Kite Fortress: the run ends on its fall.
   */
  endsRun?: boolean
}

/** A ride-keyed arrival's point is the full-speed ride this long before its seconds: a run's slow-mo has the ride ~1.3 s short of it by 40 s. */
export const RIDE_ARRIVAL_LEAD_S = 1.5
/** A ride-keyed arrival waits for the rider at most this long past its seconds. */
export const RIDE_ARRIVAL_GRACE_S = 3

/**
 * Whether a boss stage due at `at` level seconds has come: once the ride reaches track parameter `rideT` when the boss
 * arrives on the ride, else at `at`.
 */
export function stageDue(elapsed: number, at: number, progress: number, rideT?: number): boolean {
  if (rideT === undefined) return elapsed >= at
  return progress >= rideT || elapsed >= at + RIDE_ARRIVAL_GRACE_S
}

/**
 * A set piece that calls the boss in (level 10's Singing Geode, #1413) emits `event`: its tell starts then, and it
 * arrives a tell later, but never more than `earliestS` before its own second (nor after it).
 */
export const BOSS_CALL = { event: 'boss:call', earliestS: 2 } as const

/** The level second a boss due at `at`, with a tell of `tellS`, arrives when a set piece called it at `calledAt` (null: never called). */
export function calledArrival(at: number, tellS: number, calledAt: number | null): number {
  if (calledAt === null) return at
  return Math.min(at, Math.max(at - BOSS_CALL.earliestS, calledAt + tellS))
}

export interface BossState {
  spec: BossSpec
  /** Per weak point, in `spec.weakPoints` order. */
  hp: readonly number[]
  /** Weak points hidden for now (the Yeti's chest between roars): their phase holds, but they are not exposed. */
  retracted: ReadonlySet<string>
}

const NONE_RETRACTED: ReadonlySet<string> = new Set()

export function createBossState(spec: BossSpec): BossState {
  return { spec, hp: spec.weakPoints.map((w) => w.hp), retracted: NONE_RETRACTED }
}

export function isDefeated(state: BossState): boolean {
  return state.hp.every((h) => h <= 0)
}

/** Lowest phase with a weak point alive, or -1 once defeated. */
export function currentPhase(state: BossState): number {
  let phase = Infinity
  for (let i = 0; i < state.hp.length; i++) if (state.hp[i] > 0) phase = Math.min(phase, state.spec.weakPoints[i].phase)
  return phase === Infinity ? -1 : phase
}

export function exposedWeakPoints(state: BossState): WeakPointSpec[] {
  const phase = currentPhase(state)
  return state.spec.weakPoints.filter((w, i) => w.phase === phase && state.hp[i] > 0 && !state.retracted.has(w.id))
}

/** `id` hidden (`retracted`) or shown again; the same state back if that changes nothing. */
export function setRetracted(state: BossState, id: string, retracted: boolean): BossState {
  if (state.retracted.has(id) === retracted) return state
  const next = new Set(state.retracted)
  if (retracted) next.add(id)
  else next.delete(id)
  return { ...state, retracted: next }
}

/** One of `exposedWeakPoints`; allocates nothing, so the bosses' per-frame motion can ask. */
export function isExposed(state: BossState, id: string): boolean {
  const { weakPoints } = state.spec
  for (let i = 0; i < weakPoints.length; i++) {
    if (weakPoints[i].id === id) return state.hp[i] > 0 && weakPoints[i].phase === currentPhase(state) && !state.retracted.has(id)
  }
  return false
}

export function weakPointHp(state: BossState, id: string): number {
  const i = state.spec.weakPoints.findIndex((w) => w.id === id)
  return i < 0 ? 0 : state.hp[i]
}

/** One hit on `id`, taking `harm` of its hp; the same state back if it isn't exposed (unknown, destroyed, a later phase). */
export function applyHit(state: BossState, id: string, harm = 1): BossState {
  if (!isExposed(state, id)) return state
  const i = state.spec.weakPoints.findIndex((w) => w.id === id)
  const hp = state.hp.slice()
  hp[i] -= harm
  return { ...state, hp }
}

/**
 * `id` given up unhit: down to 0 hp, which scores nothing (`hitScore` is only asked on a hit), so the fight moves on
 * to its next phase. The same state back if it is already down or it is the last weak point standing: a forfeit never
 * defeats the boss.
 */
export function forfeitWeakPoint(state: BossState, id: string): BossState {
  const i = state.spec.weakPoints.findIndex((w) => w.id === id)
  if (i < 0 || state.hp[i] <= 0 || state.hp.every((h, k) => k === i || h <= 0)) return state
  const hp = state.hp.slice()
  hp[i] = 0
  return { ...state, hp }
}

export function maxHp(spec: BossSpec): number {
  return spec.weakPoints.reduce((sum, w) => sum + w.hp, 0)
}

export function hpFraction(state: BossState): number {
  const total = maxHp(state.spec)
  if (total <= 0) return 0
  return state.hp.reduce((sum, h) => sum + Math.max(0, h), 0) / total
}

export function bossMaxScore(spec: BossSpec): number {
  return spec.weakPoints.reduce((sum, w) => sum + w.score, spec.reward)
}

/**
 * The shares paid out over the hits (#2252): of a part's points, its break paying the rest, and of the reward, the kill paying
 * the rest. At half the reward a weak player who never beats the boss came within 5% of level 2's second star.
 */
export const HIT_SHARE = { part: 0.5, reward: 0.25 } as const

/** What one of `hits` equal hits pays of `points`: whole points, the rounding left to the lump at the end. */
const perHit = (points: number, hits: number) => (hits > 0 ? Math.floor(points / hits) : 0)

/** The hits the reward is paid over: those on parts with no points of their own (every boss's last phase). */
const rewardHits = (spec: BossSpec) => spec.weakPoints.reduce((sum, w) => sum + (w.score === 0 ? w.hp : 0), 0)

/**
 * Points for the hit `before` → `after` on `id` (#2252): a hit's share of the part's score, or of the reward on a part with
 * none; the rest of the score when it breaks, the rest of the reward when the boss falls. A full fight adds up to `bossMaxScore`.
 * `worn` is the hit's `wornHarm`: the hit points the wear took pay nothing, so a slow gun's win is worth less than a quick one's (#3358).
 */
export function hitScore(before: BossState, after: BossState, id: string, worn = 1): number {
  // Softer and harder hits (`applyHit`'s `harm`) pay for the whole hit points they take, so they add up to the same.
  const gone = Math.ceil(weakPointHp(before, id)) - Math.max(0, Math.ceil(weakPointHp(after, id)))
  if (gone <= 0) return 0
  const { weakPoints, reward } = after.spec
  const w = weakPoints.find((p) => p.id === id)
  if (!w) return 0
  const hits = rewardHits(after.spec)
  const rewardHit = perHit(reward * HIT_SHARE.reward, hits)
  const partHit = perHit(w.score * HIT_SHARE.part, w.hp)
  let points = Math.ceil(gone / worn) * (w.score === 0 ? rewardHit : partHit)
  if (weakPointHp(after, id) <= 0) points += w.score - partHit * w.hp
  if (isDefeated(after)) points += reward - rewardHit * hits
  return points
}
