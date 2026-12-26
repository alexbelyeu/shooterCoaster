import { useEffect, useRef, useState } from 'react'
import { sfx } from '@/audio/sfx'
import { shooter } from '@/combat/hitFeedback'
import { sharedLine } from '@/levels/twoGuns'
import { useGameStore } from '@/store/useGameStore'
import { FairBoard } from '@/ui/Fair'
import { isHeldActivation } from '@/ui/menuFocus'
import { fmt } from '@/ui/fmt'

/** The plates are dead this long, so a finger still on a trigger doesn't press one. */
const HANDOVER_MS = 900

/** The results of two guns at once (#2693): the one score, and who hit how many of it. Saves nothing. */
export default function TogetherResults() {
  const [run] = useState(() => {
    const { score, bestCombo } = useGameStore.getState()
    return { score: Math.round(score), chain: bestCombo, kills: [...shooter.kills] as [number, number] }
  })
  const [ready, setReady] = useState(false)
  const goRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), HANDOVER_MS)
    return () => window.clearTimeout(timer)
  }, [])

  function leave(again: boolean) {
    sfx().ui(again ? 'launch' : 'back')
    const s = useGameStore.getState()
    if (again) s.restartRun('results')
    else s.setPhase('levelSelect')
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
    <div className="results-screen fair-stage pass-results" data-sequence="done" data-mode="together" data-ready={ready}>
      <div className="results-card">
        <FairBoard className="results-panel" shadowClassName="results-panel-shadow fair-arrive" role="region" aria-labelledby="results-title">
          <div className="results-main">
            <h2 id="results-title" className="fair-title">
              Two Guns
            </h2>
            <p className="results-rush-time">{fmt(run.score)}</p>
            <p className="pass-line">between you, on a chain of {run.chain}</p>
            <ol className="pass-board together-board">
              {run.kills.map((kills, i) => (
                <li key={i}>
                  <span aria-hidden="true" />
                  <b>Player {i + 1}</b>
                  <strong>{kills} hit</strong>
                </li>
              ))}
            </ol>
          </div>

          <div className="results-side">
            <div className="results-actions">
              <button ref={goRef} className="fair-plate fair-go" disabled={!ready} onClick={() => leave(true)}>
                Again
              </button>
              <button className="fair-plate" disabled={!ready} onClick={() => leave(false)}>
                Levels
              </button>
            </div>
            <p className="pass-line">{sharedLine(run.kills)}</p>
          </div>
        </FairBoard>
      </div>
    </div>
  )
}
