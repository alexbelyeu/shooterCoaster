import { useGameStore } from '@/store/useGameStore'
import { RUN_SECONDS } from '@/levels/pacing'
import { boardAt, callLine, tellLine } from '@/levels/barkerCall'
import { firstHeard } from '@/levels/firstRide'
import { BALLOON_COLORS } from '@/entities/enemies/enemyPalette'
import { FairBoard } from '@/ui/Fair'
import { BARKER_CALL_UP, useCallRefused } from './callStage'

/**
 * The Barker's Call (#1367): the showman's painted board at the top of the screen naming the colour that pays double,
 * a balloon of it beside the line. It swings round to the next call a second early ("Blues next!"); the bell is
 * `LevelAudio`'s, on `barker:call`. On the level timer, like the score it promises (`barkerCall.ts`); gone from the boss's tell.
 */
export default function BarkerBoard() {
  const calls = useGameStore((s) => s.barkerCalls)
  const first = useGameStore((s) => firstHeard(s.firstRide))
  const levelTime = useGameStore((s) => RUN_SECONDS - s.timeRemaining)
  const board = calls ? boardAt(calls, levelTime) : null
  const shown = board && board.index + (board.next ? 1 : 0) >= first ? (board.next ?? board.now) : null
  const refused = useCallRefused(BARKER_CALL_UP, !!shown)
  if (!board || !shown || refused) return null
  const telling = board.next !== null
  return (
    <div key={`${shown.from}-${telling}`} className="hud-barker fair-hook" role="status">
      <FairBoard className="hud-barker-board" shadowClassName="hud-barker-board-shadow">
        <svg className="hud-barker-balloon" viewBox="0 0 20 28" aria-hidden="true">
          <path d="M10 22 L10 27" />
          <ellipse cx="10" cy="11" rx="8" ry="10" fill={BALLOON_COLORS[shown.colour]} />
        </svg>
        <span className="hud-barker-line">{telling ? tellLine(shown.colour) : callLine(shown.colour, board.index - first)}</span>
      </FairBoard>
    </div>
  )
}
