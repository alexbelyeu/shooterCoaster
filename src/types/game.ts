import type { DailyRule } from '@/levels/dailyRules'

/**
 * A run opens with `loading` (the level chunk, its scene, the shader warm-up and the audio, behind the loading screen),
 * then `intro` (the fixed-length tour of the level into the seat, #674, #675), then `countdown` (Ready / Set / GO in the seat); the clock,
 * spawns and input wait for `playing`.
 */
export type GamePhase = 'title' | 'levelSelect' | 'loading' | 'intro' | 'countdown' | 'playing' | 'paused' | 'results'

/**
 * How a run was started: the campaign, with the house rule its player called on it, if any (#2516), the Daily Run of a UTC day (`levels/daily.ts`) with its house
 * rule, if the day has one (`levels/dailyRules.ts`, #2417), or a Boss Rush stage
 * (`levels/bossRush.ts`, #1011): `stage` is its index in `rushStages`, `seconds` the level seconds of the stages behind
 * it (on the results, the whole rush's), or a Grand Tour stage (`levels/grandTour.ts`, #1299): `stage` is its index in
 * `tourStages`, `score` the score carried in from the stages behind it (on the results, the whole tour's).
 * `beat` is set on a ride from a shared link (#2559, `levels/dare.ts`): the score to beat, 0 for none. `guest` marks one
 * on a world its rider hadn't opened: it saves nothing.
 */
export type RunMode =
  | { mode: 'campaign'; rule?: DailyRule; beat?: number; guest?: boolean }
  | { mode: 'daily'; dateKey: string; rule?: DailyRule; beat?: number }
  | { mode: 'bossRush'; stage: number; seconds: number }
  | { mode: 'grandTour'; stage: number; score: number }
  /** Pass the gun (#2623, `levels/passGun.ts`): `order` and `scores` run by turn, `order` as indices into `names`; `beat` is the best score so far, 0 on the first turn. */
  | { mode: 'pass'; names: readonly string[]; order: readonly number[]; scores: readonly number[]; beat: number }
  /** Two guns at once (#2693, `combat/secondGun.ts`): the second player's gamepad on the same ride and chain. `pads`: how many of the two were in when last checked, first at Start;
   *  `lost`: one came unplugged and isn't back. Saves nothing. */
  | { mode: 'together'; pads: number; lost?: boolean }

/** A run's look (#829): `day` the level as built, `night` its turned-over ride, a Night Ride or level 7's Sunrise Ride (`turnedRide` in `levels/environments/nightPreset.ts`). */
export type RideVariant = 'day' | 'night'

/** Which screen started a run (`level_start`'s `from`): title PLAY, a level select card, the results screen or the pause menu. */
export type RunFrom = 'title' | 'select' | 'results' | 'pause'

export interface ScoreEntry {
  level: string
  score: number
  maxScore: number
  stars: number
  timestamp: number
  /** Longest kill streak ever on this level. Missing on entries saved before it existed. */
  bestCombo?: number
}

/** One row of a level's local top 10 (`store/leaderboard.ts`). */
export interface LeaderboardEntry {
  /** Three letters A-Z, or `---` for a best carried over from before the leaderboard. */
  initials: string
  score: number
  stars: number
  /** Epoch ms of the run; identifies the entry. */
  date: number
  /** `'60s'` for a run under the 60 s rules (#452); missing on a run from before them (`store/leaderboard.ts` `RULESET`). */
  ruleset?: '60s'
}

export interface ComboState {
  count: number
  multiplier: number
  /** Combo-clock seconds (`core/gameClock.ts` `comboTime`) of the last kill. */
  lastKillTime: number
}

/** The boss bar's view of a live boss (`entities/bosses/BossBase.tsx` writes it). */
export interface BossHud {
  name: string
  /** Hp left / total per weak point, in spec order: one bar segment each. */
  hp: readonly number[]
  maxHp: readonly number[]
  /** Hp the last hit took (`applyHit`'s `harm`): 1, but for the Giant Scorpion in the sand. */
  harm: number
  defeated: boolean
}
