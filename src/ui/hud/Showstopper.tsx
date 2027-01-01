import { useEffect } from 'react'
import { bindings, keyLabel, padLabel } from '@/input/bindings'
import { pullShowstopper } from '@/input/showstopperTrigger'
import { padConnected } from '@/input/gamepadInput'
import { useGameStore } from '@/store/useGameStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { FairBoard } from '@/ui/Fair'
import { touchFirst } from '@/ui/touchFirst'
import { SHOWSTOPPER_CALL, useCallRefused } from './callStage'
import { HINT_UP_MS, hintMoment, hintUp, watchShowstopperFired } from './showstopperHint'

/** In the player's own controls: a connected pad's button (a phone's too), the rocket on a touch screen, else mouse and key. */
function howTo(): string {
  if (padConnected()) return `${padLabel(bindings().pad.showstopper)} sets it off.`
  if (touchFirst()) return 'Tap the rocket.'
  return `Right-click or ${keyLabel(bindings().keys.showstopper)} sets it off.`
}

const rocket = (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M33 5 46 22H20ZM23 25H43V46H23ZM31 46h4V61h-4Z" />
  </svg>
)

/**
 * The loaded Showstopper (#2353), a painted rocket by the combo meter; on touch it is the button that fires it, by the
 * thumb. Until the player has fired one, a board says how as it loads and again as the boss arrives (`showstopperHint.ts`):
 * it hangs top centre, off the gun, and no other call is up with it (`callStage.ts`).
 */
export default function Showstopper() {
  const loaded = useGameStore((s) => s.showstopper)
  const moment = useGameStore((s) => hintMoment(s.showstopper, s.bossArrivedAt !== null))
  const fired = useSettingsStore((s) => s.showstopperFired)
  const told = useGameStore((s) => s.showstopperTold)
  // Not under Resume's countdown, when the HUD is already back.
  const playing = useGameStore((s) => s.phase === 'playing')

  const telling = playing && hintUp(fired, moment, told)
  useCallRefused(SHOWSTOPPER_CALL, telling)

  useEffect(watchShowstopperFired, [])

  useEffect(() => {
    // Firing one ends the line for good; this is for the smoke, which unloads one unfired and loads the next.
    if (!moment) useGameStore.setState({ showstopperTold: 0 })
  }, [moment])

  useEffect(() => {
    if (!telling) return
    const timer = setTimeout(() => useGameStore.setState({ showstopperTold: moment }), HINT_UP_MS)
    return () => clearTimeout(timer)
  }, [telling, moment])

  return (
    <>
      {loaded && (
        <button className="hud-showstopper" tabIndex={-1} aria-label="Fire the Showstopper" onPointerDown={pullShowstopper}>
          {rocket}
        </button>
      )}
      {telling && (
        // Keyed so the boss's arrival hangs it afresh, its fade out with it.
        <div key={moment} className="wave-announcement wave-announcement--line" role="status">
          <FairBoard className="hud-showstopper-board fair-hook" shadowClassName="hud-showstopper-hint">
            {rocket}
            <div>
              <div className="hud-showstopper-earned">You’ve earned a Showstopper!</div>
              <div className="hud-showstopper-how">{howTo()}</div>
            </div>
          </FairBoard>
        </div>
      )}
    </>
  )
}
