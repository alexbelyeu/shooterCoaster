import { useEffect, useState } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { getAllLevels } from '@/levels/LevelRegistry'
import { isNewTourBest, tourBestOn, tourKey, tourStages } from '@/levels/grandTour'
import { FairBoard } from '@/ui/Fair'
import { useModeResultsKeys } from './useModeResultsKeys'

const fmt = new Intl.NumberFormat('en-US')

/** The finished tour, read once on mount, before its score is saved. */
function snapshotTour() {
  const s = useGameStore.getState()
  const stages = tourStages(getAllLevels())
  return {
    score: s.runMode.mode === 'grandTour' ? s.runMode.score : s.score,
    worlds: stages.length,
    bossBeaten: s.bossSeconds !== null,
    previousBest: tourBestOn(s.grandTourBest, tourKey(stages)),
  }
}

/** The results screen's Grand Tour cut (#1299): the whole tour's score and the best; no stars, medals or boards. */
export default function GrandTourResults() {
  const [run] = useState(snapshotTour)
  const leave = useModeResultsKeys()
  const record = isNewTourBest(run.score, run.previousBest)

  useEffect(() => {
    useGameStore.getState().saveGrandTourScore(run.score)
  }, [run])

  return (
    <div className="results-screen fair-stage" data-sequence="done" data-mode="grandTour">
      <div className="results-card">
        <FairBoard className="results-panel" shadowClassName="results-panel-shadow fair-arrive" role="region" aria-labelledby="results-title">
          <div className="results-main">
            <h2 id="results-title" className="fair-title">
              Grand Tour
            </h2>
            <p className="results-message">
              {run.bossBeaten ? 'The whole fair, and the last boss with it.' : 'The whole fair ridden. The last boss is still up.'}
            </p>
            <div className={`results-score${record ? ' has-record' : ''}`}>
              <p className="results-rush-time" data-score={run.score}>
                {fmt.format(run.score)}
              </p>
              {record && <span className="results-record fair-showcard">New best</span>}
            </div>
            {!record && run.previousBest !== null && <p className="results-best">Your best is {fmt.format(run.previousBest)}</p>}
          </div>

          <div className="results-side">
            <ul className="results-stats">
              <li className="results-stat" data-stat="worlds">
                {run.worlds} worlds ridden
              </li>
              <li className="results-stat" data-stat="boss">
                {run.bossBeaten ? 'Last boss beaten' : 'Last boss still standing'}
              </li>
            </ul>
            <div className="results-actions">
              <button className="fair-plate fair-go" onClick={() => leave('replay')}>
                Replay
              </button>
              <button className="fair-plate" onClick={() => leave('levels')}>
                Levels
              </button>
            </div>
            <p className="results-keys">Enter or R rides again. Esc takes you to the levels.</p>
          </div>
        </FairBoard>
      </div>
    </div>
  )
}
