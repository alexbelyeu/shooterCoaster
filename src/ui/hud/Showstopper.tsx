import { useEffect, useState } from 'react'
import { pullShowstopper } from '@/input/pointerInput'
import { padConnected } from '@/input/gamepadInput'
import { useGameStore } from '@/store/useGameStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { touchFirst } from '@/ui/touchFirst'

const HINT_MS = 4000

function howTo(): string {
  if (touchFirst()) return 'You’ve earned a Showstopper! Tap the rocket.'
  return `You’ve earned a Showstopper! ${padConnected() ? 'Right bumper' : 'Right-click or Space'} sets it off.`
}

/**
 * The loaded Showstopper (#2353), a painted rocket by the combo meter; on touch it is the button that fires it, by the
 * thumb. The first one ever comes with a line on how to fire it.
 */
export default function Showstopper() {
  const loaded = useGameStore((s) => s.showstopper)
  const [hint, setHint] = useState(false)

  useEffect(() => {
    if (!loaded || useSettingsStore.getState().showstopperHintSeen) return
    useSettingsStore.setState({ showstopperHintSeen: true })
    setHint(true)
    const t = setTimeout(() => setHint(false), HINT_MS)
    return () => {
      clearTimeout(t)
      setHint(false)
    }
  }, [loaded])

  if (!loaded) return null
  return (
    <>
      <button className="hud-showstopper" tabIndex={-1} aria-label="Fire the Showstopper" onPointerDown={pullShowstopper}>
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <path d="M33 5 46 22H20ZM23 25H43V46H23ZM31 46h4V61h-4Z" />
        </svg>
      </button>
      {hint && (
        <div className="hud-bystander-hint hud-showstopper-hint" role="status">
          {howTo()}
        </div>
      )}
    </>
  )
}
