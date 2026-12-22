import { useEffect, useRef } from 'react'
import { reloadIntoRide } from '@/app/rideAgain'
import { isInRun } from '@/store/startPhase'
import { useGameStore } from '@/store/useGameStore'
import { FairBoard } from '@/ui/Fair'

/** `lost`: the browser took the canvas's WebGL context away. `none`: it never gave one. */
export type GraphicsGone = 'lost' | 'none'

/** The board in place of every screen when there is no WebGL to draw the game with (#2254); only a reload brings it back. */
export default function GraphicsGoneScreen({ gone }: { gone: GraphicsGone }) {
  const inRun = useGameStore((s) => isInRun(s.phase))
  const reload = useRef<HTMLButtonElement>(null)
  useEffect(() => reload.current?.focus({ preventScroll: true }), [])

  return (
    <div className="loading-screen">
      <FairBoard
        className="loading-card"
        shadowClassName="loading-board-shadow fair-arrive"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="graphics-gone-title"
        aria-describedby="graphics-gone-text"
      >
        <h2 id="graphics-gone-title" className="fair-title loading-name">
          {gone === 'lost' ? 'The lights went out' : 'No lights on this ride'}
        </h2>
        <p id="graphics-gone-text" className="loading-desc">
          {gone === 'none'
            ? "Your browser won't give the game any 3D graphics (WebGL). Turn on hardware acceleration in its settings, or try another browser."
            : `Your browser dropped the game's 3D graphics. Reload and ${inRun ? "we'll run this ride from the start" : 'the fair opens again'}.`}
        </p>
        <div className="loading-plates">
          <button ref={reload} className="fair-plate fair-go" onClick={reloadIntoRide}>
            Reload
          </button>
        </div>
      </FairBoard>
    </div>
  )
}
