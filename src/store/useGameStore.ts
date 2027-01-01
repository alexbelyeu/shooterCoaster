import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { changedOnly } from './changedOnlyStorage'
import { dailyMode, type DailyRule } from '@/levels/dailyRules'
import type { Route } from '@/track/mechanics'
import type { GamePhase, ScoreEntry, ComboState, BossHud, RunFrom, RunMode, RideVariant } from '@/types/game'
import {
  DEFAULT_INITIALS,
  insertEntry,
  normalizeInitials,
  RULESET,
  sanitizeLeaderboards,
  sanitizeSavedDaily,
  sanitizeSavedScores,
  sanitizeStampCard,
  sanitizeStreak,
  type Leaderboards,
} from './leaderboard'
import { seedFromQuery } from '@/utils/rng'
import { comboTime, gameTime } from '@/core/gameClock'
import { markStartup } from '@/core/startupMarks'
import { COMBO_MILESTONE_EVENT, milestoneReached } from '@/combat/comboMilestones'
import { loadsShowstopper } from '@/combat/showstopper'
import { comboExpired, comboMultiplier, keptAliveAt, type FrenzyStage } from '@/combat/comboTiers'
import { eventBus } from '@/core/EventBus'
import { useSettingsStore } from './useSettingsStore'
import { startPhaseFor } from './startPhase'
import { resetLoad } from '@/core/loadProgress'
import { NO_PICKUP, applyPickup, type PickupWeaponId, type WeaponState } from '@/combat/weapons/weaponTypes'
import { clearGhosts } from '@/combat/ghostKey'
import { dareFromQuery, dareNow, type Dare } from '@/levels/dare'
import { EMPTY_CARD, dailyKey, dailySeed, extendStreak, pruneDaily, stampDay, type DailyStreak, type StampCard } from '@/levels/daily'
import { getAllLevels, getLevelConfig, previousLevel } from '@/levels/LevelRegistry'
import { buildLevelCards, nextLevelIndex } from '@/ui/screens/levelSelectModel'
import { scoreAfterPenalty, shownScore } from '@/levels/scoring'
// The saved-medal helpers, not `levels/medals.ts`, whose table only the lazy results and level select screens need.
import { addMedals, sanitizeSavedMedals } from '@/levels/savedMedals'
import type { MedalRun } from '@/levels/medals'
import type { BarkerCall } from '@/levels/barkerCall'
import { isFirstRide } from '@/levels/firstRide'
import { bestAfter, rushKey, rushStages, rushUnlocked, sanitizeRushBest, stageSeconds, type RushBest } from '@/levels/bossRush'
import { sanitizeTourBest, tourBestAfter, tourKey, tourStages, tourUnlocked, type TourBest } from '@/levels/grandTour'
import { RUN_SECONDS } from '@/levels/pacing'
// The generated table, not `scoreLimits()`, which would pull the boss specs into the startup JS.
import { LEVEL_LIMITS } from '../../api/_lib/levelLimits'

const CAMPAIGN: RunMode = { mode: 'campaign' }
/** A Boss Rush from its first stage. */
export const BOSS_RUSH: RunMode = { mode: 'bossRush', stage: 0, seconds: 0 }
/** A Grand Tour from its first world. */
export const GRAND_TOUR: RunMode = { mode: 'grandTour', stage: 0, score: 0 }

export interface StartRunOptions {
  seed?: number
  mode?: RunMode
  replay?: boolean
  from?: RunFrom
  /** A campaign or pass-the-gun run's Night Ride (#829); under a house rule the rule says. */
  variant?: RideVariant
  /** The UTC day the ride was picked on, when that was before the start (a tap just before midnight); today by default. */
  day?: string
}

const boardCeilings = () => Object.fromEntries(Object.entries(LEVEL_LIMITS).map(([id, l]) => [id, l.maxScore]))

/** Which modes `scores` open on their own; the store keeps each open from then on. */
function modesOpenedBy(scores: Record<string, ScoreEntry>) {
  const stars = (id: string) => scores[id]?.stars ?? 0
  return { rush: rushUnlocked(getAllLevels(), stars), tour: tourUnlocked(getAllLevels(), stars) }
}

interface GameState {
  phase: GamePhase
  /** Also ends a resume countdown. */
  setPhase: (phase: GamePhase) => void
  /** Still `paused` through the resume Ready / GO (`ui/hud/Countdown` sets `playing` on GO), so nothing moves until then. */
  resuming: boolean
  /**
   * A no-op in photo mode (#832): only Back (`setPhoto(false)`) leaves it, so the pause card's Esc, still
   * listening through its exit animation, and a pad's Start never start the countdown from a photo.
   */
  resume: () => void
  /** Photo mode (#828): the paused ride's camera orbits for a picture, the pause card and HUD hidden. Only while paused. */
  photo: boolean
  /** Enters photo mode (a no-op unless paused and not counting down to resume) or leaves it. */
  setPhoto: (on: boolean) => void

  currentLevel: string | null

  /** Seeds this run's enemy spawns. */
  runSeed: number
  /** Bumped by every `startRun`: per-run state resets on it, never on a phase change (paused → playing can be a Restart). */
  runId: number
  runMode: RunMode
  runFrom: RunFrom
  /** Day, or the level's Night Ride (#829): set by every `startRun` (day unless asked; a house rule brings its own), kept by a restart. */
  runVariant: RideVariant
  /** Level time the run's ride and timer start at: 0, or a Boss Rush stage's start a few seconds before its boss. */
  runStartAt: number
  /** The UTC day the run started on: only a daily started on its own day stamps the week's card (#2625). */
  runDay: string
  /** The run is its rider's first (`levels/firstRide.ts`), set by every `startRun`: fewer calls on the HUD, the same scoring. */
  firstRide: boolean
  /** What the HUD has to call out now, shown or not (`ui/hud/callStage.ts`). */
  callsUp: number
  /** The run's Barker's Calls (#1367, `levels/barkerCall.ts`), or null on a level the barker doesn't call: set once a run by `GameTimer`. */
  barkerCalls: readonly BarkerCall[] | null
  /** The last campaign level started, persisted: title PLAY falls back to it once every level has a star. */
  lastLevel: string | null
  /**
   * The one way to start a level (enters `loading`, `playing` under `?e2e=1`; `startPhase.ts`); seed precedence:
   * `seed` > `?seed=` > the daily seed of `mode.dateKey` (daily runs) > `Date.now()`. A `replay` (and every Boss Rush stage) skips the
   * intro, and the loading screen too when the level is still warm. A campaign run from level select unless told otherwise.
   */
  startRun: (levelId: string, options?: StartRunOptions) => void
  /** Starts the player's next level (`nextLevelIndex`, the one level select focuses first): title PLAY, #329. */
  startNextRun: (from: RunFrom) => void
  /** The shared link's dare (#2559) while the title offers it; any run's start and the level select drop it. */
  dare: Dare | null
  /** Starts the dare's ride, with the sender's seed: on a world still locked as a guest, for this ride only. */
  startDare: () => void
  /** Starts the Boss Rush or the Grand Tour from its first stage. */
  startMode: (mode: 'bossRush' | 'grandTour', from: RunFrom, replay?: boolean) => void
  /** Restarts the current level in the same mode: a daily and a dare keep their seed, any other campaign run gets a fresh one; a Boss Rush starts over from its first stage. */
  restartRun: (from: RunFrom) => void
  /** Play ended at level time `endedAt`: the results (a passed gun's turn puts its score in the round), or a Boss Rush's next stage after a beaten boss. */
  endRun: (endedAt: number) => void
  /** This run's loading screen goes straight to the countdown (a restart), not the intro. */
  skipIntro: boolean

  /** This run's on-ride photo once it develops behind the results; every `startRun` and the level's unmount drop it. */
  ridePhoto: RidePhoto | null
  /** Keeps run `runId`'s JPEG, unless a new run has started since; null drops the photo. Either revokes the old one's URL. */
  setRidePhoto: (photo: Omit<RidePhoto, 'url'> | null) => void
  /** This run's kill-cam once its boss is down (#1309); every `startRun` and the level's unmount drop it. */
  killCam: KillCam | null
  /** Keeps run `runId`'s clip, unless a new run has started since; null drops it. Either frees the old one's frames. */
  setKillCam: (clip: KillCam | null) => void

  score: number
  addScore: (points: number) => void

  kills: number
  shotsFired: number
  /** Bullets that hit a target (`processHit`), each once however many it pierces. */
  hits: number
  bestCombo: number
  registerShot: (bullets?: number) => void
  /** `inFrenzy`: the hit's shot was fired in FRENZY, so it pairs with a `frenzyShots` count (#904). */
  registerHit: (inFrenzy: boolean) => void
  /** Shots and hits while a FRENZY's slow-mo is on (`frenzy` not 'off'), for the Frenzy medals (#879). */
  frenzyShots: number
  frenzyHits: number
  /** What the run did that a medal may name (#2463): the word each set piece, bonus or golden thing sends, once per time. */
  feats: readonly string[]
  addFeat: (word: string) => void
  /** Level 3's netted whale freed this run (#1380): it rams the Kraken under the sea (#1486, `Kraken.tsx`). */
  whaleFreed: boolean
  freeWhale: () => void
  /** Ids of the bystanders shot this run (#518). */
  bystandersHit: readonly string[]
  /** Takes `penalty` off the score (floored at 0) once per bystander: the points actually taken, null when `id` was already hit. */
  hitBystander: (id: string, penalty: number) => number | null
  /** Trick shots called this run (#2459, `combat/trickShots.ts`). */
  tricks: number
  countTrick: () => void
  /** Belay duty (#1391): climbers saved from a pest this run, and the whippers (a pest reached its climber). */
  climbersSaved: number
  whippers: number
  /** Scores a save's `points` at the combo's multiplier, like a kill, and counts it. */
  saveClimber: (points: number) => void
  addWhipper: () => void

  // Combo (tiers and windows: combat/comboTiers.ts; expiry: combat/comboRuntime.hot.ts)
  combo: ComboState
  /** A Showstopper is loaded (#2353): the chain loads one (`combat/showstopper.ts`), and it stays through a lost chain until fired. */
  showstopper: boolean
  /** The last moment of the ride its how-to line was up for in full (`ui/hud/showstopperHint.ts`); here, as the HUD unmounts in a pause (#3282). */
  showstopperTold: number
  /** Call before `addScore`, so the kill scores at the tier it reaches. */
  registerKill: () => void
  /** A hit that feeds the chain without a kill (a jelly's charging hit, #2073): counts in the combo, not in `kills`. */
  registerChainHit: () => void
  /** A hit on an enemy or a boss's part or projectile (#2170, #3050), or one that works a set piece (#2255): restarts a live chain's window, as a kill does, without a link. */
  keepChain: () => void
  resetCombo: () => void

  weapon: WeaponState
  pickUpWeapon: (id: PickupWeaponId) => void

  /** The way this run takes through the track's junctions (#702): 'hard' once the switch sign is shot. */
  route: Route
  setRoute: (route: Route) => void

  timeRemaining: number
  setTimeRemaining: (t: number) => void

  /** The kill strip (`enemyCounts`): counted enemies killed, of every one that came at the rider (#2101). */
  enemiesHit: number
  totalEnemies: number
  setEnemyCounts: (hit: number, total: number) => void

  /** The live boss, for the HUD; null when none is up. */
  boss: BossHud | null
  setBoss: (boss: BossHud | null) => void
  /** Game time of the boss's arrival (its first HUD), and the game seconds it took to beat; null until then. */
  bossArrivedAt: number | null
  bossSeconds: number | null
  /** Level second of the run's `run:cleared`, where a Boss Rush stage's clock stops, or null. */
  clearedAt: number | null
  /** Level seconds at which a One Chain ride (#2566) lost its chain, or null. */
  chainLostAt: number | null

  savedScores: Record<string, ScoreEntry>
  /** Keeps the higher score's entry; `bestCombo` is kept at its max across runs either way. */
  saveScore: (entry: ScoreEntry) => void
  /** Medal ids each level has won (`levels/medals.ts`) and the sights and champions shot there (`levels/spotted.ts`), campaign runs only; persisted. */
  savedMedals: Record<string, string[]>
  saveMedals: (levelId: string, won: readonly string[]) => void

  leaderboards: Leaderboards
  /** The default for the next entry. */
  lastInitials: string
  /** Enters a run under `lastInitials`; returns its 0-based rank, or null when it misses the board. */
  addLeaderboardEntry: (levelId: string, run: { score: number; stars: number; date: number }) => number | null
  setEntryInitials: (levelId: string, date: number, initials: string) => void
  /** Settings "Clear local data": scores, stars (so unlocks), leaderboards, the last level played and the Daily Run's bests, streak and stamp card, the bests under a called rule, the Boss Rush best. */
  clearLocalData: () => void

  /** Best daily run per UTC day (`YYYY-MM-DD`), the last `DAILY_KEEP_DAYS` only; never touches `savedScores`. */
  savedDaily: Record<string, ScoreEntry>
  dailyStreak: DailyStreak
  stampCard: StampCard
  /** Keeps the higher score of the day and extends the streak. */
  saveDailyScore: (entry: ScoreEntry, dateKey: string) => void
  /** Saves a finished run where its mode keeps bests: the day's daily best, the level's best under the called rule, or its campaign best. */
  saveRunResult: (entry: ScoreEntry) => void
  /** Best runs under a called house rule (#2516) by `ruleKey`, persisted; never touch `savedScores`. */
  savedRuleScores: Record<string, ScoreEntry>
  /** The fastest whole Boss Rush in level seconds and the stages it was set on, persisted; null before the first. */
  bossRushBest: RushBest | null
  saveBossRushTime: (seconds: number, complete: boolean) => void
  /** Set once every level has `RUSH_STARS` and kept, persisted: a new level doesn't lock the rush again (#1221). */
  bossRushUnlocked: boolean
  /** The Grand Tour's own, at `TOUR_STARS` (#2356). */
  grandTourUnlocked: boolean
  /** The highest Grand Tour score and the worlds it was set over, persisted; null before the first. */
  grandTourBest: TourBest | null
  saveGrandTourScore: (score: number) => void
  /** The campaign's ending (#2464) over the level select: `opening` until its night park has drawn, then `open`. */
  ending: 'opening' | 'open' | null
  /** Set as the ending first opens and kept, persisted: the results offer it once, the level select from then on. */
  endingSeen: boolean
  setEnding: (ending: 'opening' | 'open' | null) => void

  timeScale: number
  frenzy: FrenzyStage
  /** Only `combat/slowMo.hot.ts` calls this (lint: `sc/one-slow-mo-writer`); everyone else requests a slow-mo there. */
  setSlowMo: (timeScale: number, frenzy: FrenzyStage) => void

  /** The mounted level's shader warm-up is done (`canvas/ShaderWarmup.tsx`); the loading screen holds until then. */
  sceneReady: boolean
  setSceneReady: (ready: boolean) => void
  /** A chunk this run needs failed on its loading screen, which now offers to try again (`app/giveUpRun.ts`, #2990). */
  downloadFailed: boolean

  isLevelUnlocked: (levelId: string) => boolean
}

/** The run's on-ride photo (#701): a JPEG in memory for that run only, never uploaded or stored. */
export interface RidePhoto {
  runId: number
  blob: Blob
  /** An object URL for the results print, revoked when the photo is dropped. */
  url: string
  width: number
  height: number
}

/** The run's kill-cam (#1309): the boss's defeat as downscaled frames, in memory for that run only. */
export interface KillCam {
  runId: number
  /** The boss's name, for the card's label. */
  boss: string
  /** In play order, each `width` x `height`: 2D canvases, replaced in place on the results by bitmaps that outlast a lost graphics context (`canvas/KillCam.tsx`). */
  frames: (HTMLCanvasElement | ImageBitmap)[]
  /** Each frame's time from the first, in seconds of play. */
  stamps: number[]
  /** The first frame after the boss fell. */
  killIndex: number
  width: number
  height: number
}

/**
 * Gives canvases' and bitmaps' memory back now rather than at the next collection: a kill-cam clip's here, the capture's ring in
 * `canvas/KillCam.tsx` (kept here, not in `canvas/killCam.ts`: the store is in the startup chunk).
 */
export function freeFrames(frames: readonly (HTMLCanvasElement | ImageBitmap)[]) {
  for (const f of frames) {
    if ('close' in f) f.close()
    else f.width = f.height = 0
  }
}

const NO_COMBO: ComboState = { count: 0, multiplier: 1, lastKillTime: 0 }

type Chain = Pick<GameState, 'combo' | 'bestCombo' | 'showstopper' | 'runMode'>

/** The run's house rule: a Daily Run's (#2417), or the one its player called on a campaign ride (#2516). */
export const houseRule = (mode: RunMode) => ('rule' in mode ? mode.rule : undefined)

/** How many times as fast as the clock on the wall the run's level time goes (Full Steam, #2652). */
export const runPace = (mode: RunMode) => houseRule(mode)?.pace ?? 1

/** The whole seconds a rider still has of a ride with `timeRemaining` of its level time to go. */
export const secondsLeft = (timeRemaining: number, mode: RunMode) => Math.max(0, Math.ceil(timeRemaining / runPace(mode) - 1e-6))

/** The rule called on a campaign ride: such a run keeps a best of its own and touches nothing else of the campaign's. */
export const calledRule = (mode: RunMode) => (mode.mode === 'campaign' ? mode.rule : undefined)

/** A dare's guest ride on a world its rider hasn't opened (#2559): nothing of it is saved. */
export const guestRide = (mode: RunMode) => mode.mode === 'campaign' && mode.guest === true

/** The score to beat, a shared link's or the round's when the gun is passed (0: none yet); undefined on any other run. */
export const dareScore = (mode: RunMode) => ('beat' in mode ? mode.beat : undefined)

/** Whether a run is a step in the campaign: its stars, medals, ghost and boards count. */
export const countsForCampaign = (mode: RunMode) => mode.mode === 'campaign' && !mode.rule && !mode.guest

/** A best under a called rule: its key in `savedRuleScores`. */
export const ruleKey = (levelId: string, rule: DailyRule) => `${levelId}:${rule.id}`

/** The chain one more link long (or restarted, if it lapsed), the best chain of the run, and the Showstopper it holds or loads. */
function chained({ combo: { count, lastKillTime }, bestCombo, showstopper, runMode }: Chain): Partial<Chain> {
  const now = comboTime()
  const next = comboExpired(count, lastKillTime, now) ? 1 : count + 1
  return { bestCombo: Math.max(bestCombo, next), showstopper: showstopper || loadsShowstopper(count, next, houseRule(runMode)?.showstopperEvery), combo: { count: next, multiplier: comboMultiplier(next), lastKillTime: now } }
}

function callMilestone(from: number, to: number) {
  const milestone = milestoneReached(from, to)
  if (milestone > 0) eventBus.emit(COMBO_MILESTONE_EVENT, milestone)
}

/** The per-run state a fresh store and every `startRun` begin from. */
const FRESH_RUN = {
  score: 0,
  kills: 0,
  shotsFired: 0,
  hits: 0,
  frenzyShots: 0,
  frenzyHits: 0,
  feats: [],
  whaleFreed: false,
  downloadFailed: false,
  bossArrivedAt: null,
  bossSeconds: null,
  clearedAt: null,
  chainLostAt: null,
  bystandersHit: [] as readonly string[],
  tricks: 0,
  climbersSaved: 0,
  whippers: 0,
  bestCombo: 0,
  combo: NO_COMBO,
  showstopper: false,
  showstopperTold: 0,
  timeScale: 1,
  frenzy: 'off',
  boss: null,
  weapon: NO_PICKUP,
  route: 'easy',
  ridePhoto: null,
  killCam: null,
} satisfies Partial<GameState>

const urlSearch = (): string | null =>
  typeof window !== 'undefined' && window.location ? window.location.search : null

function urlSeed(): number | null {
  const search = urlSearch()
  return search === null ? null : seedFromQuery(search)
}

/** The current run's best so far in its own mode: today's daily best, the level's best under the called rule, or its campaign best. */
export function runBest(s: Pick<GameState, 'runMode' | 'currentLevel' | 'savedDaily' | 'savedRuleScores' | 'savedScores'>): ScoreEntry | undefined {
  if (s.runMode.mode === 'daily') return s.savedDaily[s.runMode.dateKey]
  // A Boss Rush races the clock (`rushSeconds`), a Grand Tour's score runs over every world, and a passed gun is in several hands:
  // one level's campaign best is no mark for any of them.
  if (s.runMode.mode === 'bossRush' || s.runMode.mode === 'grandTour' || s.runMode.mode === 'pass' || s.runMode.mode === 'together' || guestRide(s.runMode)) return undefined
  if (!s.currentLevel) return undefined
  const rule = calledRule(s.runMode)
  return rule ? s.savedRuleScores[ruleKey(s.currentLevel, rule)] : s.savedScores[s.currentLevel]
}

/** The Boss Rush's time so far, as its results will count it: the stages behind plus this one's up to its clear. 0 in any other mode. */
export function rushSeconds(s: Pick<GameState, 'runMode' | 'phase' | 'resuming' | 'runStartAt' | 'clearedAt' | 'timeRemaining'>): number {
  if (s.runMode.mode !== 'bossRush') return 0
  // Off the ride `timeRemaining` is the last stage's, and on the results `endRun` has added this stage already.
  const riding = s.phase === 'playing' || s.phase === 'paused' || s.resuming
  return s.runMode.seconds + (riding ? stageSeconds({ startAt: s.runStartAt }, s.clearedAt ?? RUN_SECONDS - s.timeRemaining) : 0)
}

/** What the current run did that medals read (#879); null on a daily or under a called rule, neither a step in the campaign. */
export function medalRun(s: GameState): MedalRun | null {
  if (!countsForCampaign(s.runMode)) return null
  return {
    shotsFired: s.shotsFired,
    hits: s.hits,
    bestCombo: s.bestCombo,
    bystandersHit: s.bystandersHit.length,
    route: s.route,
    feats: s.feats,
    frenzyShots: s.frenzyShots,
    frenzyHits: s.frenzyHits,
    bossSeconds: s.bossSeconds,
  }
}

/**
 * The run's targets hit (#1745): the spawner's tally of its counted enemies, so never more than `totalEnemies`; an escaped
 * enemy stays in the total as a miss (#2101). The HUD,
 * pause board and results all read it; `kills` counts every kill the combo does (boss weak points, the golden target,
 * bonus targets), which is no count of the level's targets.
 */
export function targetsHit(s: Pick<GameState, 'enemiesHit'>): number {
  return s.enemiesHit
}

/** The level PLAY starts: the one level select focuses first (#329). */
export function nextRunLevel({ savedScores, isLevelUnlocked, lastLevel }: Pick<GameState, 'savedScores' | 'isLevelUnlocked' | 'lastLevel'>): string {
  const cards = buildLevelCards(getAllLevels(), savedScores, isLevelUnlocked, {})
  return cards[nextLevelIndex(cards, lastLevel)].id
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      phase: 'title',
      setPhase: (phase) => set({ phase, resuming: false, photo: false, ...(phase === 'levelSelect' && { dare: null }) }),
      resuming: false,
      resume: () => set((s) => (s.phase === 'paused' && !s.photo ? { resuming: true } : {})),
      photo: false,
      setPhoto: (on) => set((s) => (on ? (s.phase === 'paused' && !s.resuming ? { photo: true } : {}) : { photo: false })),
      setRidePhoto: (photo) => {
        const s = get()
        if (photo ? photo.runId !== s.runId : !s.ridePhoto) return
        if (s.ridePhoto) URL.revokeObjectURL(s.ridePhoto.url)
        set({ ridePhoto: photo && { ...photo, url: URL.createObjectURL(photo.blob) } })
      },
      setKillCam: (clip) => {
        const s = get()
        if (clip ? clip.runId !== s.runId : !s.killCam) return
        if (s.killCam) freeFrames(s.killCam.frames)
        set({ killCam: clip })
      },

      ...FRESH_RUN,
      currentLevel: null,

      runSeed: 0,
      runId: 0,
      runMode: CAMPAIGN,
      runFrom: 'select',
      runVariant: 'day',
      runStartAt: 0,
      runDay: '',
      firstRide: false,
      callsUp: 0,
      barkerCalls: null,
      lastLevel: null,
      startRun: (levelId, { seed, mode = CAMPAIGN, replay = false, from = 'select', variant = 'day', day = dailyKey(new Date()) } = {}) => {
        markStartup('runStart')
        const fallback = mode.mode === 'daily' ? dailySeed(mode.dateKey) : Date.now()
        const rule = houseRule(mode)
        const s = get()
        // A new level isn't warmed up yet: the outgoing level's `sceneReady` must not end its loading screen (#597).
        const warm = levelId === s.currentLevel && s.sceneReady
        // A Boss Rush stage starts mid-ride: the intro tour from the station would end in a jump to its start. A Grand Tour
        // stage after the first goes straight from the last world's ride to this one's countdown.
        const skipIntro = replay || mode.mode === 'bossRush' || (mode.mode === 'grandTour' && mode.stage > 0)
        const phase = startPhaseFor({ search: urlSearch() ?? '', warm, replay: skipIntro })
        // The same level's scene stays mounted and won't report its stages again, warm or still warming up; an
        // unmounted one was zeroed as it left (`unloadLevel`) and reports them all once it mounts.
        if (levelId !== s.currentLevel) resetLoad(levelId)
        if (s.ridePhoto) URL.revokeObjectURL(s.ridePhoto.url)
        if (s.killCam) freeFrames(s.killCam.frames)
        set({
          ...FRESH_RUN,
          score: mode.mode === 'grandTour' ? mode.score : 0,
          weapon: rule?.gun ? { id: rule.gun, until: Infinity } : NO_PICKUP,
          currentLevel: levelId,
          runSeed: (seed ?? urlSeed() ?? fallback) >>> 0,
          runMode: mode,
          runFrom: from,
          runVariant: rule || (mode.mode !== 'campaign' && mode.mode !== 'pass' && mode.mode !== 'together') ? (rule?.variant ?? 'day') : variant,
          runStartAt: mode.mode === 'bossRush' ? (rushStages(getAllLevels())[mode.stage]?.startAt ?? 0) : 0,
          runDay: day,
          firstRide: isFirstRide(levelId, mode, s.savedScores),
          lastLevel: mode.mode === 'campaign' && !mode.guest ? levelId : s.lastLevel,
          dare: null,
          runId: s.runId + 1,
          sceneReady: warm,
          phase,
          resuming: false,
          photo: false,
          skipIntro,
        })
      },
      startMode: (mode, from, replay) => {
        const levels = getAllLevels()
        if (mode === 'bossRush') get().startRun(rushStages(levels)[0].levelId, { mode: BOSS_RUSH, from, replay })
        else get().startRun(tourStages(levels)[0].levelId, { mode: GRAND_TOUR, from, replay })
      },
      restartRun: (from) => {
        const { currentLevel, runMode, runSeed, runVariant, startRun, startMode } = get()
        if (!currentLevel) return
        // A restart is a replay wherever it is from: warm on world 1 it goes straight to the countdown, and from a later
        // world it loads world 1 and skips its intro tour (#674).
        if (runMode.mode === 'bossRush' || runMode.mode === 'grandTour') {
          startMode(runMode.mode, from, true)
          return
        }
        startRun(currentLevel, { seed: runMode.mode === 'daily' || dareScore(runMode) !== undefined ? runSeed : undefined, mode: runMode, replay: true, from, variant: runVariant })
      },
      startNextRun: (from) => {
        get().startRun(nextRunLevel(get()), { from })
      },
      // The portal build sends no links (#254) and follows none.
      dare: __PORTAL_BUILD__ ? null : dareFromQuery(urlSearch() ?? ''),
      startDare: () => {
        const { dare, isLevelUnlocked, startRun } = get()
        if (!dare) return
        const { levelId, seed, night, dateKey } = dare
        const { daily, beat } = dareNow(dare)
        if (daily && dateKey) {
          startRun(levelId, { mode: { ...dailyMode(dateKey), beat }, seed, from: 'title' })
          return
        }
        startRun(levelId, {
          mode: { mode: 'campaign', beat, guest: !isLevelUnlocked(levelId) },
          seed,
          variant: night ? 'night' : 'day',
          from: 'title',
        })
      },
      endRun: (endedAt) => {
        const s = get()
        const mode = s.runMode
        if (mode.mode === 'grandTour') {
          // Every stage runs to its end (the last also to its boss's defeat), then the next world takes the score on.
          const next = tourStages(getAllLevels())[mode.stage + 1]
          if (next) s.startRun(next.levelId, { mode: { mode: 'grandTour', stage: mode.stage + 1, score: s.score }, from: s.runFrom })
          else set({ runMode: { ...mode, score: s.score }, phase: 'results', resuming: false, photo: false })
          return
        }
        if (mode.mode === 'pass') {
          set({ runMode: { ...mode, scores: [...mode.scores, shownScore(s.score)] }, phase: 'results', resuming: false, photo: false })
          return
        }
        if (mode.mode !== 'bossRush') {
          s.setPhase('results')
          return
        }
        const stages = rushStages(getAllLevels())
        const seconds = mode.seconds + stageSeconds(stages[mode.stage], endedAt)
        const next = s.bossSeconds !== null ? stages[mode.stage + 1] : undefined
        if (next) s.startRun(next.levelId, { mode: { mode: 'bossRush', stage: mode.stage + 1, seconds }, from: s.runFrom })
        else set({ runMode: { ...mode, seconds }, phase: 'results', resuming: false, photo: false })
      },
      skipIntro: false,

      addScore: (points) => set((s) => ({ score: s.score + points * s.combo.multiplier })),
      registerShot: (bullets = 1) =>
        set((s) => ({ shotsFired: s.shotsFired + bullets, frenzyShots: s.frenzyShots + (s.frenzy === 'off' ? 0 : bullets) })),
      registerHit: (inFrenzy) => set((s) => ({ hits: s.hits + 1, frenzyHits: s.frenzyHits + (inFrenzy ? 1 : 0) })),
      addFeat: (word) => set((s) => ({ feats: [...s.feats, word] })),
      freeWhale: () => set({ whaleFreed: true }),
      hitBystander: (id, penalty) => {
        const s = get()
        if (s.bystandersHit.includes(id)) return null
        const score = scoreAfterPenalty(s.score, penalty)
        set({ score, bystandersHit: [...s.bystandersHit, id] })
        return s.score - score
      },
      countTrick: () => set((s) => ({ tricks: s.tricks + 1 })),
      saveClimber: (points) => {
        get().addScore(points)
        set((s) => ({ climbersSaved: s.climbersSaved + 1 }))
      },
      addWhipper: () => set((s) => ({ whippers: s.whippers + 1 })),

      registerKill: () => {
        const from = get().combo.count
        set((s) => ({ kills: s.kills + 1, ...chained(s) }))
        callMilestone(from, get().combo.count)
      },
      registerChainHit: () => {
        const from = get().combo.count
        set(chained)
        callMilestone(from, get().combo.count)
      },
      keepChain: () =>
        set((s) => {
          const lastKillTime = keptAliveAt(s.combo.count, s.combo.lastKillTime, comboTime())
          return lastKillTime === s.combo.lastKillTime ? s : { combo: { ...s.combo, lastKillTime } }
        }),
      resetCombo: () => set({ combo: NO_COMBO }),

      pickUpWeapon: (id) => set({ weapon: applyPickup(id, gameTime()) }),
      setRoute: (route) => set({ route }),

      timeRemaining: 0,
      setTimeRemaining: (t) => set({ timeRemaining: t }),

      enemiesHit: 0,
      totalEnemies: 0,
      setEnemyCounts: (hit, total) => set({ enemiesHit: hit, totalEnemies: total }),

      setSlowMo: (timeScale, frenzy) => set({ timeScale, frenzy }),

      setBoss: (boss) =>
        set((s) => {
          if (!boss) return { boss }
          if (s.bossArrivedAt === null) return { boss, bossArrivedAt: gameTime() }
          if (boss.defeated && s.bossSeconds === null) return { boss, bossSeconds: gameTime() - s.bossArrivedAt }
          return { boss }
        }),

      sceneReady: false,
      setSceneReady: (ready) => set({ sceneReady: ready }),

      savedScores: {},
      saveScore: (entry) =>
        set((s) => {
          const existing = s.savedScores[entry.level]
          const bestCombo = Math.max(existing?.bestCombo ?? 0, entry.bestCombo ?? 0)
          if (!existing || entry.score > existing.score) {
            const savedScores = { ...s.savedScores, [entry.level]: { ...entry, bestCombo } }
            const { rush, tour } = modesOpenedBy(savedScores)
            return { savedScores, bossRushUnlocked: s.bossRushUnlocked || rush, grandTourUnlocked: s.grandTourUnlocked || tour }
          }
          if (bestCombo > (existing.bestCombo ?? 0)) {
            return { savedScores: { ...s.savedScores, [entry.level]: { ...existing, bestCombo } } }
          }
          return {}
        }),
      savedMedals: {},
      saveMedals: (levelId, won) =>
        set((s) => {
          const kept = addMedals(s.savedMedals[levelId], won)
          if (kept.length === (s.savedMedals[levelId]?.length ?? 0)) return {}
          return { savedMedals: { ...s.savedMedals, [levelId]: kept } }
        }),

      leaderboards: {},
      lastInitials: DEFAULT_INITIALS,
      addLeaderboardEntry: (levelId, run) => {
        const s = get()
        const { board, rank } = insertEntry(s.leaderboards[levelId] ?? [], { ...run, initials: s.lastInitials, ruleset: RULESET })
        if (rank !== null) set({ leaderboards: { ...s.leaderboards, [levelId]: board } })
        return rank
      },
      setEntryInitials: (levelId, date, initials) =>
        set((s) => {
          const letters = normalizeInitials(initials)
          const board = s.leaderboards[levelId]
          if (!board?.some((e) => e.date === date)) return { lastInitials: letters }
          return {
            lastInitials: letters,
            leaderboards: {
              ...s.leaderboards,
              [levelId]: board.map((e) => (e.date === date ? { ...e, initials: letters } : e)),
            },
          }
        }),
      clearLocalData: () => {
        clearGhosts()
        useSettingsStore.getState().setGunFinish('house')
        set({
          savedScores: {},
          savedMedals: {},
          leaderboards: {},
          lastInitials: DEFAULT_INITIALS,
          savedDaily: {},
          savedRuleScores: {},
          dailyStreak: { count: 0, lastKey: null },
          stampCard: EMPTY_CARD,
          lastLevel: null,
          bossRushBest: null,
          bossRushUnlocked: false,
          grandTourUnlocked: false,
          grandTourBest: null,
          endingSeen: false,
        })
      },

      savedDaily: {},
      dailyStreak: { count: 0, lastKey: null },
      stampCard: EMPTY_CARD,
      saveDailyScore: (entry, dateKey) =>
        set((s) => {
          const existing = s.savedDaily[dateKey]
          const best = existing && existing.score >= entry.score ? existing : entry
          return {
            savedDaily: pruneDaily({ ...s.savedDaily, [dateKey]: best }, dateKey),
            dailyStreak: extendStreak(s.dailyStreak, dateKey),
          }
        }),
      saveRunResult: (entry) => {
        const { runMode, runDay, stampCard, savedRuleScores, saveDailyScore, saveScore } = get()
        const rule = calledRule(runMode)
        if (rule) {
          const key = ruleKey(entry.level, rule)
          if (entry.score > (savedRuleScores[key]?.score ?? -1)) set({ savedRuleScores: { ...savedRuleScores, [key]: entry } })
        } else if (runMode.mode === 'daily') {
          saveDailyScore(entry, runMode.dateKey)
          if (runDay === runMode.dateKey) set({ stampCard: stampDay(stampCard, runDay) })
        } else if (countsForCampaign(runMode)) saveScore(entry)
      },
      savedRuleScores: {},
      bossRushBest: null,
      saveBossRushTime: (seconds, complete) =>
        set((s) => ({ bossRushBest: bestAfter(s.bossRushBest, seconds, complete, rushKey(rushStages(getAllLevels()))) })),
      bossRushUnlocked: false,
      grandTourUnlocked: false,
      grandTourBest: null,
      saveGrandTourScore: (score) =>
        set((s) => ({ grandTourBest: tourBestAfter(s.grandTourBest, score, tourKey(tourStages(getAllLevels()))) })),
      ending: null,
      endingSeen: false,
      setEnding: (ending) => set(ending === 'opening' ? { ending, endingSeen: true, phase: 'levelSelect' } : { ending }),

      isLevelUnlocked: (levelId) => {
        if (!getLevelConfig(levelId)) return false
        const prev = previousLevel(levelId)
        return prev === null || (get().savedScores[prev]?.stars ?? 0) >= 1
      },
    }),
    {
      name: 'shootercoaster-scores',
      storage: changedOnly(createJSONStorage(() => window.localStorage)),
      partialize: (state) => ({
        savedScores: state.savedScores,
        savedMedals: state.savedMedals,
        leaderboards: state.leaderboards,
        lastInitials: state.lastInitials,
        savedDaily: state.savedDaily,
        dailyStreak: state.dailyStreak,
        stampCard: state.stampCard,
        lastLevel: state.lastLevel,
        bossRushBest: state.bossRushBest,
        bossRushUnlocked: state.bossRushUnlocked,
        grandTourUnlocked: state.grandTourUnlocked,
        grandTourBest: state.grandTourBest,
        endingSeen: state.endingSeen,
        savedRuleScores: state.savedRuleScores,
      }),
      // Hand-edited, older or half-written storage loads as valid data or not at all.
      merge: (persisted, current) => {
        const p = (typeof persisted === 'object' && persisted !== null ? persisted : {}) as Record<string, unknown>
        const savedScores = sanitizeSavedScores(p.savedScores)
        const { rush, tour } = modesOpenedBy(savedScores)
        const bossRushBest = sanitizeRushBest(p.bossRushBest)
        const grandTourBest = sanitizeTourBest(p.grandTourBest)
        // A best of either shape (a bare number from before #1221 too) means the rush was open.
        const rushKept = p.bossRushUnlocked === true || typeof p.bossRushBest === 'number' || bossRushBest !== null
        // Before #2356 one flag opened both modes, so a save without the tour's own takes the rush's.
        const tourKept = (p.grandTourUnlocked ?? rushKept) === true || grandTourBest !== null
        return {
          ...current,
          savedScores,
          savedMedals: sanitizeSavedMedals(p.savedMedals),
          leaderboards: sanitizeLeaderboards(p.leaderboards, savedScores, boardCeilings()),
          lastInitials: normalizeInitials(p.lastInitials),
          savedDaily: sanitizeSavedDaily(p.savedDaily),
          dailyStreak: sanitizeStreak(p.dailyStreak),
          stampCard: sanitizeStampCard(p.stampCard),
          lastLevel: typeof p.lastLevel === 'string' && getLevelConfig(p.lastLevel) ? p.lastLevel : null,
          bossRushBest,
          bossRushUnlocked: rushKept || rush,
          grandTourUnlocked: tourKept || tour,
          grandTourBest,
          endingSeen: p.endingSeen === true,
          savedRuleScores: sanitizeSavedScores(p.savedRuleScores),
        }
      },
    },
  ),
)

/**
 * The level second now: the run's game time from its `runStartAt` (a restart starts it again; a Boss Rush stage starts
 * near its boss). What a level's timed twists step on (the haboob, Grid Down, the shelf break, the Overflow). No allocation.
 */
export function levelTime(): number {
  return gameTime() + useGameStore.getState().runStartAt
}
