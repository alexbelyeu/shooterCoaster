import { useEffect, useRef, useState } from 'react'
import { sfx } from '@/audio/sfx'
import { nextTurn, roundAgain, roundOver, standings, toBeatLine, turnName, verdict, type PassRound } from '@/levels/passGun'
import { useGameStore } from '@/store/useGameStore'
import { FairBoard } from '@/ui/Fair'
import { isHeldActivation } from '@/ui/menuFocus'

const fmt = new Intl.NumberFormat('en-US')

/** The plates are dead this long, so the last shooter's trigger finger doesn't start the next one's turn or drop the round. */
const HANDOVER_MS = 900

/** Between two turns of a passed gun (#2623): who is up and the score to beat, waiting for them; after the last, the round's board. */
export default function PassResults() {
  const [round] = useState(() => useGameStore.getState().runMode as PassRound)
  const [ready, setReady] = useState(false)
  const goRef = useRef<HTMLButtonElement>(null)
  const left = useRef(false)
  const over = roundOver(round)
  const call = over ? verdict(round, fmt.format) : { title: `${turnName(round)}, You're Up`, line: toBeatLine(round, fmt.format) }

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), HANDOVER_MS)
    return () => window.clearTimeout(timer)
  }, [])

  function leave(on: boolean) {
    if (left.current) return
    left.current = true
    sfx().ui(on ? 'launch' : 'back')
    const s = useGameStore.getState()
    if (!on || !s.currentLevel) s.setPhase('levelSelect')
    else s.startRun(s.currentLevel, over ? roundAgain(round, s) : nextTurn(round, s))
  }

  useEffect(() => {
    if (!ready) return
    goRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (isHeldActivation(e.key, e.repeat)) e.preventDefault()
      else if (e.key === 'Escape' && !e.repeat) leave(false)
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [ready])

  return (
    <div className="results-screen fair-stage pass-results" data-sequence="done" data-mode="pass" data-pass={over ? 'board' : 'card'} data-ready={ready}>
      <div className="results-card">
        <FairBoard className="results-panel" shadowClassName="results-panel-shadow fair-arrive" role="region" aria-labelledby="results-title">
          <div className="results-main">
            <h2 id="results-title" className="fair-title">
              {call.title}
            </h2>
            <p className="pass-line">{call.line}</p>
            {over ? (
              <ol className="pass-board">
                {standings(round).map(({ name, score, place }) => (
                  <li key={name} className={place === 1 && score > 0 ? 'is-winner' : undefined}>
                    <span>{place}</span>
                    <b>{name}</b>
                    <strong>{fmt.format(score)}</strong>
                  </li>
                ))}
              </ol>
            ) : (
              <>
                <p className="results-rush-time" data-beat={Math.max(...round.scores)}>
                  {fmt.format(Math.max(...round.scores))}
                </p>
                <p className="pass-line">to beat</p>
              </>
            )}
          </div>

          <div className="results-side">
            <div className="results-actions">
              <button ref={goRef} className="fair-plate fair-go" disabled={!ready} onClick={() => leave(true)}>
                {over ? 'Again' : 'Start'}
              </button>
              <button className="fair-plate" disabled={!ready} onClick={() => leave(false)}>
                Levels
              </button>
            </div>
            <p className="pass-line">{over ? 'Again turns the order round, on a fresh ride.' : 'Hand over the gun. The ride waits for you.'}</p>
          </div>
        </FairBoard>
      </div>
    </div>
  )
}
