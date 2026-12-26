import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent } from 'react'
import { secondsLeft, targetsHit, useGameStore } from '@/store/useGameStore'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { computeStars } from '@/levels/scoring'
import { rushStages } from '@/levels/bossRush'
import { tourStages } from '@/levels/grandTour'
import { turnName } from '@/levels/passGun'
import type { RunMode } from '@/types/game'
import { FairBoard, FairStars } from '@/ui/Fair'
import { menuFocus } from '@/ui/menuFocus'
import { PAUSE_MENU, type PauseMenuAction } from './pauseMenu'
import { bindings, keyLabel, matchesKey, subscribeBindings } from '@/input/bindings'
import { fmt } from '@/ui/fmt'

/**
 * A passed gun's turn (#2623), two guns at once (#2693), or a Boss Rush or Grand Tour stage's line, as on the HUD less the world's name the card's title already shows (#1299): their
 * carried score earns no stars. Null on a campaign or daily run.
 */
function stageLine(runMode: RunMode): string | null {
  if (runMode.mode === 'bossRush') return `Boss ${runMode.stage + 1} of ${rushStages(getAllLevels()).length}`
  if (runMode.mode === 'pass') return `${turnName(runMode)} has the gun, turn ${runMode.scores.length + 1} of ${runMode.names.length}`
  if (runMode.mode === 'together') return runMode.lost ? 'A controller came unplugged. Plug it in, or ride on without it' : 'Two guns, one chain'
  if (runMode.mode === 'grandTour') return `World ${runMode.stage + 1} of ${tourStages(getAllLevels()).length}`
  return null
}

interface PauseScreenProps {
  onSettings: () => void
}

/**
 * The stopped ride's board (docs/art/PERSONALITY.md): the level, how long was left, the score and stars so far (a Boss Rush
 * or Grand Tour stage's line instead), hits;
 * Resume (also Esc) as the one gilt plate, then Restart / Photo / Settings / Quit.
 */
export default function PauseScreen({ onSettings }: PauseScreenProps) {
  const levelId = useGameStore((s) => s.currentLevel)
  const score = useGameStore((s) => Math.round(s.score))
  const timeRemaining = useGameStore((s) => s.timeRemaining)
  const hit = useGameStore(targetsHit)
  const total = useGameStore((s) => s.totalEnemies)
  const runMode = useGameStore((s) => s.runMode)
  const pauseKey = useSyncExternalStore(subscribeBindings, bindings).keys.pause
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  // One go each: a passed gun's turn is never ridden again for a better score.
  const menu = runMode.mode === 'pass' ? PAUSE_MENU.filter((b) => b.action !== 'restart') : PAUSE_MENU
  const config = levelId ? getLevelConfig(levelId) : undefined

  useEffect(() => {
    buttons.current[0]?.focus({ preventScroll: true })
  }, [])

  // On window: Esc (always the way out) and the pause key resume, with nothing focused too.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.key === 'Escape' || matchesKey(bindings(), 'pause', e.key)) && !e.repeat) useGameStore.getState().resume()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function run(action: PauseMenuAction) {
    const store = useGameStore.getState()
    if (action === 'resume') store.resume()
    else if (action === 'restart') store.restartRun('pause')
    else if (action === 'photo') store.setPhoto(true)
    else if (action === 'settings') onSettings()
    else if (action === 'quit') store.setPhase('levelSelect')
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const from = buttons.current.findIndex((b) => b === document.activeElement)
    const to = menuFocus(Math.max(from, 0), e.key, menu.length)
    if (to === null) return
    e.preventDefault()
    buttons.current[to]?.focus()
  }

  if (!config) return null

  const stage = stageLine(runMode)
  const stars = computeStars(score, config.maxScore, config.starThresholds)
  const seconds = secondsLeft(timeRemaining, runMode)

  return (
    <div className="pause-screen pause-menu fair-stage">
      <FairBoard
        className="pause-card"
        shadowClassName="pause-board-shadow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
      >
        <h2 id="pause-title" className="fair-title">
          {config.name}
        </h2>
        <p className="pause-state">
          Ride stopped with {seconds} {seconds === 1 ? 'second' : 'seconds'} to go
        </p>

        <div className="pause-run">
          <strong className="fair-number">{fmt(score)}</strong>
          {stage === null ? (
            <FairStars earned={stars} label={`${stars} of 3 stars so far`} />
          ) : (
            <p className="pause-stage" data-stat="stage">
              {stage}
            </p>
          )}
          <p>Points</p>
          <p className="pause-hits" data-stat="hits">
            <b>{hit}</b> of {total} hit
          </p>
        </div>

        <div className="pause-actions" onKeyDown={onMenuKeyDown}>
          {menu.map(({ action, label }, i) => (
            <button
              key={action}
              ref={(el) => {
                buttons.current[i] = el
              }}
              className={`fair-plate${action === 'resume' ? ' fair-go' : ''}`}
              onClick={() => run(action)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="pause-keys">{pauseKey === 'Escape' ? 'Esc' : `Esc or ${keyLabel(pauseKey)}`} gets you back on. Arrows and Enter pick.</p>
      </FairBoard>
    </div>
  )
}
