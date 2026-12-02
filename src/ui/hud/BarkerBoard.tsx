import { useEffect, useMemo } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { RUN_SECONDS } from '@/levels/pacing'
import { boardAt, callLine, levelCalls, tellLine } from '@/levels/barkerCall'
import { BALLOON_COLORS } from '@/entities/enemies/enemyPalette'
import { sfx } from '@/audio/sfx'
import { FairBoard } from '@/ui/Fair'

/**
 * The Barker's Call (#1367): the showman's painted board at the top of the screen naming the colour that pays double,
 * a balloon of it beside the line. It swings round to the next call a second early ("Blues next!") and the bell rings as
 * the call changes. On the level timer, like the score it promises (`barkerCall.ts`); gone from the boss's tell.
 */
export default function BarkerBoard({ levelId }: { levelId: string }) {
  const runSeed = useGameStore((s) => s.runSeed)
  const levelTime = useGameStore((s) => RUN_SECONDS - s.timeRemaining)
  const calls = useMemo(() => levelCalls(getLevelConfig(levelId), runSeed, RUN_SECONDS), [levelId, runSeed])
  const board = calls ? boardAt(calls, levelTime) : null
  const callFrom = board?.now?.from ?? null

  useEffect(() => {
    if (callFrom !== null && useGameStore.getState().phase === 'playing') sfx().barkerCall()
  }, [callFrom])

  const shown = board?.next ?? board?.now
  if (!board || !shown) return null
  const telling = board.next !== null
  return (
    <div key={`${shown.from}-${telling}`} className="hud-barker fair-hook" role="status" data-barker-colour={shown.colour} data-barker-tell={telling}>
      <FairBoard className="hud-barker-board" shadowClassName="hud-barker-board-shadow">
        <svg className="hud-barker-balloon" viewBox="0 0 20 28" aria-hidden="true">
          <path d="M10 22 L10 27" />
          <ellipse cx="10" cy="11" rx="8" ry="10" fill={BALLOON_COLORS[shown.colour]} />
        </svg>
        <span className="hud-barker-line">{telling ? tellLine(shown.colour) : callLine(shown.colour, board.index)}</span>
      </FairBoard>
    </div>
  )
}
