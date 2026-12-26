import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { sfx } from '@/audio/sfx'
import { padConnected, padCount, subscribePads } from '@/input/gamepadInput'
import { nameArrow, newRound, PLAYER_COUNTS } from '@/levels/passSetup'
import { INITIALS_LENGTH } from '@/store/leaderboard'
import { useGameStore } from '@/store/useGameStore'
import { FairBoard } from '@/ui/Fair'
import { isHeldActivation, menuFocus } from '@/ui/menuFocus'

const PAD_NEEDED = 'The second gun is a controller. Plug one in and press any button on it.'
const PADS_READY = 'Player 1 has the mouse, or the first of two controllers. Player 2 has the other.'

interface Props {
  /** The open worlds; `night`: the wall's switch has this one on its Night Ride. */
  worlds: readonly { id: string; name: string; night: boolean }[]
  /** The world the board opens on. */
  first: string
  onBack: () => void
}

/** Pass the gun's board (#2623), in the level wall's place: the world, how many play, and a name for each who wants one; or two guns at once (#2693), once a gamepad is there for the second. */
export default function PassSetup({ worlds, first, onBack }: Props) {
  const [at, setAt] = useState(() => Math.max(0, worlds.findIndex((w) => w.id === first)))
  const [count, setCount] = useState<number>(PLAYER_COUNTS[0])
  const [names, setNames] = useState<readonly string[]>(['', '', '', ''])
  const [together, setTogether] = useState(false)
  const pad = useSyncExternalStore(subscribePads, padConnected)
  const startRef = useRef<HTMLButtonElement>(null)
  const started = useRef(false)
  const world = worlds[at]

  useEffect(() => {
    startRef.current?.focus({ preventScroll: true })
  }, [])

  const rename = (i: number, name: string) => setNames((all) => all.map((n, k) => (k === i ? name : n)))

  function turnWorld(step: number) {
    sfx().ui('select')
    setAt((i) => (i + step + worlds.length) % worlds.length)
  }

  function start() {
    if (started.current) return
    started.current = true
    sfx().ui('launch')
    useGameStore.getState().startRun(world.id, { mode: together ? { mode: 'together', pads: padCount() } : newRound(count, names), variant: world.night ? 'night' : 'day' })
  }

  function back() {
    if (!started.current) onBack()
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      back()
      return
    }
    // The Enter that opened the board, still held, must not start the round.
    if (isHeldActivation(e.key, e.repeat)) {
      e.preventDefault()
      return
    }
    const box = e.target instanceof HTMLInputElement ? e.target : null
    const turned = box && nameArrow(box.value, box.selectionStart ?? 0, e.key)
    if (box && turned) {
      e.preventDefault()
      // In the box first: React then finds the text it renders already there and leaves the letter selected.
      box.value = turned.letters
      box.setSelectionRange(turned.slot, turned.slot + 1)
      rename(Number(box.dataset.player), turned.letters)
      return
    }
    const controls = [...e.currentTarget.querySelectorAll<HTMLElement>('button, input')]
    const next = menuFocus(controls.indexOf(e.target as HTMLElement), box && e.key === 'Enter' ? 'ArrowDown' : e.key, controls.length)
    if (next === null) return
    e.preventDefault()
    controls[next].focus()
  }

  const arrow = (step: 1 | -1, label: string) => (
    <button type="button" className="fair-plate" aria-label={label} onClick={() => turnWorld(step)}>
      <svg viewBox="0 0 20 20" aria-hidden="true" style={{ rotate: `${step * 90}deg` }}>
        <path d="M10 3l7 12H3z" />
      </svg>
    </button>
  )

  return (
    <div className="results-screen fair-stage pass-setup" onKeyDown={onKeyDown}>
      <div className="results-card">
        <FairBoard className="results-panel" shadowClassName="results-panel-shadow fair-arrive" role="region" aria-labelledby="pass-title">
          <div className="results-main">
            <h2 id="pass-title" className="fair-title">
              Pass the Gun
            </h2>
            <p className="pass-line">{together ? 'Two guns on one ride, one score, one chain.' : 'Same ride for everyone, one go each.'} Nothing here touches your own scores.</p>
            <div className="pass-world">
              {worlds.length > 1 && arrow(-1, 'Previous world')}
              <p aria-live="polite" data-world={world.id}>
                {world.name}
                {world.night && <span>Night Ride</span>}
              </p>
              {worlds.length > 1 && arrow(1, 'Next world')}
            </div>
            <div className="pass-count" role="group" aria-label="How to share">
              {[false, true].map((both) => (
                <button
                  key={String(both)}
                  type="button"
                  className="fair-plate"
                  aria-pressed={both === together}
                  onClick={() => {
                    sfx().ui('select')
                    setTogether(both)
                  }}
                >
                  {both ? 'Together' : 'Take turns'}
                </button>
              ))}
            </div>
            {!together && (
              <div className="pass-count" role="group" aria-label="Players">
                {PLAYER_COUNTS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="fair-plate"
                    aria-pressed={n === count}
                    onClick={() => {
                      sfx().ui('select')
                      setCount(n)
                    }}
                  >
                    {n} players
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="results-side">
            {together ? (
              <p className="pass-line" role="status">
                {pad ? PADS_READY : PAD_NEEDED}
              </p>
            ) : (
              <div className="pass-names">
                {names.slice(0, count).map((name, i) => (
                  <label key={i}>
                    Player {i + 1}
                    <input
                      data-player={i}
                      value={name}
                      placeholder="Initials"
                      maxLength={INITIALS_LENGTH}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      enterKeyHint="next"
                      onChange={(e) => rename(i, e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                    />
                  </label>
                ))}
              </div>
            )}
            <div className="results-actions">
              {(!together || pad) && (
                <button ref={startRef} type="button" className="fair-plate fair-go" onClick={start}>
                  Start
                </button>
              )}
              <button type="button" className="fair-plate" onClick={back}>
                Back
              </button>
            </div>
          </div>
        </FairBoard>
      </div>
    </div>
  )
}
