import { eventBus } from '@/core/EventBus'
import { SHOWSTOPPER_FIRED_EVENT } from '@/combat/showstopper'
import { useSettingsStore } from '@/store/useSettingsStore'

/** How long the how-to line must have been up to count as read: `.hud-showstopper-hint`'s four seconds and its fade out. */
export const HINT_READ_MS = 4250

/** Call as the how-to line goes up; the returned stop, called before it counts as seen, leaves it to show again next time (#2410). */
export function watchShowstopperHint(): () => void {
  const seen = () => useSettingsStore.setState({ showstopperHintSeen: true })
  const timer = setTimeout(seen, HINT_READ_MS)
  eventBus.on(SHOWSTOPPER_FIRED_EVENT, seen)
  return () => {
    clearTimeout(timer)
    eventBus.off(SHOWSTOPPER_FIRED_EVENT, seen)
  }
}
