import { eventBus } from '@/core/EventBus'
import { SHOWSTOPPER_FIRED_EVENT } from '@/combat/showstopper'
import { useSettingsStore } from '@/store/useSettingsStore'

/** How long the how-to line hangs each time: `.hud-showstopper-hint`'s four seconds and its fade out. */
export const HINT_UP_MS = 4250

/** A boss's entrance is the ride's best picture, so the line keeps off it this long (#3296). */
export const ENTRANCE_MS = 3000

/** What is left of the entrance, ms: 0 with no boss yet, or one that has been there a while (the HUD is back from a pause). */
export const entranceLeftMs = (bossArrivedAt: number | null, now: number): number =>
  bossArrivedAt === null ? 0 : Math.max(0, ENTRANCE_MS - (now - bossArrivedAt) * 1000)

/** The run's moments for the line, in order: 0 with none loaded, 1 once one is, 2 once the boss is there with it. */
export const hintMoment = (loaded: boolean, bossArrived: boolean): number => (loaded ? (bossArrived ? 2 : 1) : 0)

/** Whether the line is up: until the player has ever fired one, once for each moment past the last one `told` (#3267). */
export const hintUp = (fired: boolean, moment: number, told: number): boolean => !fired && moment > told

/** Counts it as learned when a Showstopper is fired, the line up or not; returns the stop. */
export const watchShowstopperFired = (): (() => void) =>
  eventBus.on(SHOWSTOPPER_FIRED_EVENT, () => useSettingsStore.setState({ showstopperFired: true }))
