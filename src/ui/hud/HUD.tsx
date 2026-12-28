import { lazy, Suspense, useEffect, useMemo } from 'react'
import { targetsHit, useGameStore } from '@/store/useGameStore'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { rushStages } from '@/levels/bossRush'
import { tourStages } from '@/levels/grandTour'
import { bindings, matchesKey } from '@/input/bindings'
import { isUiTarget } from '@/input/pointerInput'
import { pullShowstopper } from '@/input/showstopperTrigger'
import { loadLevelScene } from '@/canvas/loadLevelScene'
import ScoreDisplay from './ScoreDisplay'
import TimerBar from './TimerBar'
import ComboMeter from './ComboMeter'
import FrenzyFlash from './FrenzyFlash'
import SnowSplat from './SnowSplat'
import BossBar from './BossBar'
import Showstopper from './Showstopper'
import WeaponBadge from './WeaponBadge'
import BystanderHint from './BystanderHint'
import TrackRadar from './TrackRadar'
import { setTimeScaleOverride, timeScaleOverride } from '@/combat/slowMo.hot'

/** "5 of 86 hit" under the score. Renders on kills only. */
function KillStrip() {
  const total = useGameStore((s) => s.totalEnemies)
  const hit = useGameStore(targetsHit)
  return (
    <div className="hud-kills">
      <span className="hud-kills-count">
        <span className="hud-kills-value">{hit}</span> of {total} hit
      </span>
    </div>
  )
}

/** "Boss 2 of 8" under the score on a Boss Rush stage (#1011), where there is nothing else to count. */
function RushStrip({ stage }: { stage: number }) {
  const stages = useMemo(() => rushStages(getAllLevels()).length, [])
  return (
    <div className="hud-kills" data-rush-stage={stage + 1}>
      <span className="hud-kills-count">
        Boss <span className="hud-kills-value">{stage + 1}</span> of {stages}
      </span>
    </div>
  )
}

/** "World 3 of 10, Frozen Peaks" under the hit count on a Grand Tour stage (#1299): how far round the fair the tour is. */
function TourStrip({ stage, name }: { stage: number; name: string }) {
  const stages = useMemo(() => tourStages(getAllLevels()).length, [])
  return (
    <div className="hud-kills" data-tour-stage={stage + 1}>
      <span className="hud-kills-count">
        World <span className="hud-kills-value">{stage + 1}</span> of {stages}, {name}
      </span>
    </div>
  )
}

/** The second player's (#2693), in the level core with the gun it aims. */
const SecondCrosshair = lazy(() => loadLevelScene().then((core) => ({ default: core.SecondCrosshair })))

/** The Barker's board (#1367), in the theme park's chunk: only its level calls colours. */
const BarkerBoard = lazy(() => loadLevelScene().then((core) => core.loadWorld('themePark')).then((world) => ({ default: world.barkerBoard! })))

/**
 * In-play HUD. The root only subscribes to the current level, so it renders once
 * per level; each widget subscribes to its own store slice (see ScoreDisplay for
 * the rAF score tween).
 */
export default function HUD() {
  const currentLevel = useGameStore((s) => s.currentLevel)
  const rushStage = useGameStore((s) => (s.runMode.mode === 'bossRush' ? s.runMode.stage : null))
  const tourStage = useGameStore((s) => (s.runMode.mode === 'grandTour' ? s.runMode.stage : null))
  const together = useGameStore((s) => s.runMode.mode === 'together')
  const config = currentLevel ? getLevelConfig(currentLevel) : null

  // The player's keys (`bindings.ts`), and the developer's backtick (`), which freezes / unfreezes for screenshots.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (matchesKey(bindings(), 'pause', e.key)) useGameStore.getState().setPhase('paused')
      if (e.key === '`') setTimeScaleOverride(timeScaleOverride() === 0 ? null : 0)
      // The HUD is up through a resume's countdown too, where Space is still the menus' key.
      if (matchesKey(bindings(), 'showstopper', e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && useGameStore.getState().phase === 'playing') {
        // Or Space would press a control left focused, such as the sound button.
        e.preventDefault()
        if (!e.repeat) pullShowstopper()
      }
    }
    // The right mouse button fires the Showstopper.
    const handleContextMenu = (e: MouseEvent) => {
      if (useGameStore.getState().phase === 'playing' && !isUiTarget(e.target)) e.preventDefault()
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('contextmenu', handleContextMenu)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('contextmenu', handleContextMenu)
    }
  }, [])

  if (!config || !currentLevel) return null

  return (
    <div className="hud">
      <div className="hud-panel hud-panel--left">
        <ScoreDisplay />
        {rushStage === null ? <KillStrip /> : <RushStrip stage={rushStage} />}
        {tourStage !== null && <TourStrip stage={tourStage} name={config.name} />}
      </div>
      <div className="hud-panel hud-panel--right">
        <TimerBar />
      </div>
      <BossBar />
      <FrenzyFlash />
      <SnowSplat />
      <ComboMeter />
      <WeaponBadge />
      <Showstopper />
      <BystanderHint levelId={currentLevel} />
      {config.barkerCall && (
        <Suspense fallback={null}>
          <BarkerBoard />
        </Suspense>
      )}
      <TrackRadar levelId={currentLevel} />
      {/* Touch has no Escape key: an always-available pause button. */}
      <button
        className="hud-pause-button"
        onClick={() => useGameStore.getState().setPhase('paused')}
        aria-label="Pause"
        title="Pause (Esc)"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <rect x="6" y="4" width="4" height="16" rx="1" />
          <rect x="14" y="4" width="4" height="16" rx="1" />
        </svg>
      </button>
      {/* The first player's crosshair is rendered globally in App.tsx. */}
      {together && (
        <Suspense fallback={null}>
          <SecondCrosshair />
        </Suspense>
      )}
    </div>
  )
}
