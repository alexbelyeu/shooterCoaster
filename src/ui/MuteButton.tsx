import { useEffect, useSyncExternalStore } from 'react'
import { useSettingsStore } from '@/store/useSettingsStore'
import { bindings, keyLabel, matchesKey, subscribeBindings } from '@/input/bindings'

/** The corner's sound button, with the mute key's one listener. The ride wall hangs its own `MuteToggle` and CSS hides this one (#2773). */
export default function MuteButton() {
  const toggleMute = useSettingsStore((s) => s.toggleMute)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A key another handler already took (the results' initials entry) is not a mute.
      if (e.defaultPrevented) return
      // A letter typed into a text box (the pass-the-gun names) is that letter.
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (matchesKey(bindings(), 'mute', e.key)) toggleMute()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleMute])

  return <MuteToggle className="mute-button" />
}

export function MuteToggle({ className }: { className: string }) {
  const muted = useSettingsStore((s) => s.muted)
  const toggleMute = useSettingsStore((s) => s.toggleMute)
  const key = keyLabel(useSyncExternalStore(subscribeBindings, bindings).keys.mute)
  return (
    <button
      className={className}
      onClick={toggleMute}
      title={muted ? `Unmute (${key})` : `Mute (${key})`}
      aria-label={muted ? 'Unmute' : 'Mute'}
    >
      {muted ? (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 5L6 9H2v6h4l5 4V5z" />
          <line x1="23" y1="9" x2="17" y2="15" />
          <line x1="17" y1="9" x2="23" y2="15" />
        </svg>
      ) : (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 5L6 9H2v6h4l5 4V5z" />
          <path d="M19.07 4.93a10 10 0 010 14.14" />
          <path d="M15.54 8.46a5 5 0 010 7.07" />
        </svg>
      )}
      <span className="mute-key-hint">{key}</span>
    </button>
  )
}
