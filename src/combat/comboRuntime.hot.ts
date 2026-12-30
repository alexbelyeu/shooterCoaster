/**
 * Combo upkeep ticked by `GameTimer` on playing frames: the game and combo clocks, lapsed chains and starting the 5× slow-mo.
 * The combo clock holds while a boss has no weak point open to shots (`COMBO_HOLD.boss`: from its banner to its first
 * open window, #2128, and between its windows, #2170): the game's own lull never runs a chain's window out. Through an
 * open window a hit on it restarts the window as a kill does (`useGameStore` `keepChain`, #2170). Its defeat holds the clock
 * for the rest of the run (`COMBO_HOLD.won`, #2253); a hazard (`hazardHit`) or a bystander hit still breaks the chain.
 * Emits 'combo:broken' { count, tier } when a 2×+ chain lapses or is broken (`breakCombo`) and 'combo:frenzy' { count } on entering 5×.
 */
import { houseRule, useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { advanceGameTime, comboTime, levelSeconds, resetGameTime } from '@/core/gameClock'
import { FRENZY, TOP_TIER, comboExpired, comboTierIndex } from './comboTiers'
import { firstHazardHit, resetHazardHits, type HazardKind } from './hazardHits'
import { requestSlowMo } from './slowMo.hot'
import { resetTricks } from './trickShots'

export interface ComboBrokenEvent {
  count: number
  tier: number
}

/** Game seconds from a One Chain ride's lost chain to its results: time to see it go. `GameTimer` holds them as it does a boss win's. */
const CHAIN_LOST_HOLD_SECONDS = 2
const CHAIN_LOST_LABEL = 'Chain dropped! Ride over'

let prevTier = 0
/** Real playing seconds since this run's last frenzy started. */
let sinceFrenzy = Infinity
/** `boss`: a boss is on its way (`BossSpawner`, its banner) or standing with none of its weak points open to shots (`BossBase`). `won`: the run's boss is beaten (`BossBase`). */
export const COMBO_HOLD = { boss: false, won: false }
/** Chains whose window ran out, for the e2e hook's `comboLapses` (#2170): a hazard's `breakCombo` is not a lapse. */
export const COMBO_LAPSES = { count: 0 }

const brokenEvent: ComboBrokenEvent = { count: 0, tier: 0 }
const frenzyEvent = { count: 0 }

export function resetComboRuntime(): void {
  resetGameTime()
  prevTier = 0
  sinceFrenzy = Infinity
  COMBO_HOLD.boss = false
  COMBO_HOLD.won = false
  resetTricks()
  resetHazardHits()
}

export function tickCombo(delta: number): void {
  const store = useGameStore.getState()

  // Before the clock moves, so a chain that reached 5× and lapses in the same (long) frame still counts.
  const { count, lastKillTime } = store.combo
  const tier = comboTierIndex(count)
  if (tier === TOP_TIER && prevTier < TOP_TIER && sinceFrenzy >= FRENZY.cooldownS) {
    sinceFrenzy = 0
    requestSlowMo('frenzy')
    frenzyEvent.count = count
    eventBus.emit('combo:frenzy', frenzyEvent)
  } else sinceFrenzy += delta
  prevTier = tier

  // Held, the combo clock stands still, so no chain can lapse.
  advanceGameTime(delta * store.timeScale, COMBO_HOLD.boss || COMBO_HOLD.won)
  if (comboExpired(count, lastKillTime, comboTime())) {
    COMBO_LAPSES.count++
    breakCombo(true)
  }
}

/** Ends the chain now. `own`: by the rider's own doing, a lapse or a bystander hit (`bystanderHit.ts`), which also ends a One Chain ride (#2566); a hazard's break never does. */
export function breakCombo(own = false): void {
  const store = useGameStore.getState()
  const { count } = store.combo
  const tier = comboTierIndex(count)
  store.resetCombo()
  if (tier >= 1) {
    brokenEvent.count = count
    brokenEvent.tier = tier
    eventBus.emit('combo:broken', brokenEvent)
    if (own && store.chainLostAt === null && houseRule(store.runMode)?.oneChain) {
      // eslint-disable-next-line sc/no-hot-path-alloc -- once a ride
      useGameStore.setState({ chainLostAt: levelSeconds() })
      eventBus.emit('wave:announce', CHAIN_LOST_LABEL)
      eventBus.emit('run:cleared', CHAIN_LOST_HOLD_SECONDS)
    }
  }
}

/** A thrown or surging hazard reached the rider: the run's first of its `kind` is a warning, each later one breaks the chain (#3091). The caller shows the hit either way. */
export function hazardHit(kind: HazardKind): void {
  if (!firstHazardHit(kind)) breakCombo()
}
