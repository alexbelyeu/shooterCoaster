/**
 * Combo upkeep ticked by `GameTimer` on playing frames: the game and combo clocks, lapsed chains and starting the 5× slow-mo.
 * The combo clock holds while a boss arrives (`holdComboForBoss`, from its banner until a weak point is open to
 * shots in the rider's view, #2128): the game's own lull never runs a chain's window out.
 * Emits 'combo:broken' { count, tier } when a 2×+ chain lapses or is broken (`breakCombo`) and 'combo:frenzy' { count } on entering 5×.
 */
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { advanceComboTime, advanceGameTime, comboTime, resetGameTime } from '@/core/gameClock'
import { FRENZY, TOP_TIER, comboExpired, comboTierIndex } from './comboTiers'
import { requestSlowMo } from './slowMo.hot'

export interface ComboBrokenEvent {
  count: number
  tier: number
}

let prevTier = 0
/** Real playing seconds since this run's last frenzy started. */
let sinceFrenzy = Infinity
/** A boss is on its way and none of its open weak points is in the rider's view yet. */
let bossArriving = false

const brokenEvent: ComboBrokenEvent = { count: 0, tier: 0 }
const frenzyEvent = { count: 0 }

export function resetComboRuntime(): void {
  resetGameTime()
  prevTier = 0
  sinceFrenzy = Infinity
  bossArriving = false
}

/** The boss's banner (`BossSpawner`, its tell starting): the chain's window stops running. */
export function holdComboForBoss(): void {
  bossArriving = true
}

/** A weak point is open to shots and in view (`BossBase`), or the boss went: the window runs again from where it stood. */
export function releaseComboHold(): void {
  bossArriving = false
}

export function comboHeld(): boolean {
  return bossArriving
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

  const step = delta * store.timeScale
  advanceGameTime(step)
  if (bossArriving) return
  advanceComboTime(step)
  if (comboExpired(count, lastKillTime, comboTime())) breakCombo()
}

/** Ends the chain now: a lapse, or a bystander hit (`bystanderHit.ts`). */
export function breakCombo(): void {
  const store = useGameStore.getState()
  const { count } = store.combo
  const tier = comboTierIndex(count)
  store.resetCombo()
  if (tier >= 1) {
    brokenEvent.count = count
    brokenEvent.tier = tier
    eventBus.emit('combo:broken', brokenEvent)
  }
}
