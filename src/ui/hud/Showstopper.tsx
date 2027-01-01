import { useEffect, useState } from 'react'
import { gameTime } from '@/core/gameClock'
import { bindings, keyLabel, padLabel } from '@/input/bindings'
import { pullShowstopper } from '@/input/showstopperTrigger'
import { padConnected } from '@/input/gamepadInput'
import { useGameStore } from '@/store/useGameStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { FairBoard } from '@/ui/Fair'
import { touchFirst } from '@/ui/touchFirst'
import { SHOWSTOPPER_CALL, useCallRefused } from './callStage'
import { HINT_UP_MS, entranceLeftMs, hintMoment, hintUp, watchShowstopperFired } from './showstopperHint'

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
 * thumb. Until the player has fired one, a board says how as it loads and again once the boss has made his entrance (`showstopperHint.ts`):
 * it hangs under the score, off the bosses and the gun, and no other call is up with it (`callStage.ts`).
 */
export default function Showstopper() {
  const loaded = useGameStore((s) => s.showstopper)
  const bossArrivedAt = useGameStore((s) => s.bossArrivedAt)
  const moment = hintMoment(loaded, bossArrivedAt !== null)
  const fired = useSettingsStore((s) => s.showstopperFired)
  const told = useGameStore((s) => s.showstopperTold)
  // Not under Resume's countdown, when the HUD is already back.
  const playing = useGameStore((s) => s.phase === 'playing')

  // The arrival whose entrance is over. Left to compare, so the line is down in the very render the boss arrives in.
  const [entered, setEntered] = useState(() => (entranceLeftMs(bossArrivedAt, gameTime()) ? null : bossArrivedAt))
  const telling = playing && entered === bossArrivedAt && hintUp(fired, moment, told)
  useCallRefused(SHOWSTOPPER_CALL, telling)

  useEffect(watchShowstopperFired, [])

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setEntered(bossArrivedAt), entranceLeftMs(bossArrivedAt, gameTime()))
    return () => clearTimeout(timer)
  }, [playing, bossArrivedAt])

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
        <div role="status">
          <FairBoard className="hud-showstopper-board fair-hook" shadowClassName="hud-showstopper-hint hud-panel--left">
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
