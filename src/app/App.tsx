import { lazy, Suspense, useState, useEffect, useRef, useSyncExternalStore } from 'react'
import { AnimatePresence, LazyMotion, MotionConfig, m } from 'framer-motion'
import GameCanvas from '@/canvas/GameCanvas'
import { useGameStore } from '@/store/useGameStore'
import { isLevelActive } from '@/store/startPhase'
import TitleScreen from '@/ui/screens/TitleScreen'
import { introStartedAt, subscribeIntroClock } from '@/core/introShot'
import LoadingScreen from '@/ui/screens/LoadingScreen'
import MuteButton from '@/ui/MuteButton'
import Crosshair from '@/combat/Crosshair'
import { startTitleMusic, stopTitleMusic } from '@/audio/titleMusic'
import { sfx } from '@/audio/sfx'
import { whenAudioReady } from '@/audio/AudioEngine'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { usePauseOnHidden } from './usePauseOnHidden'
import { useGamepad } from '@/input/gamepadInput'
import { useHaptics } from '@/input/useHaptics'
import Screen from './Screen'
import { perfRequested } from '@/perf/perfFlag'
import { loadLevelScene } from '@/canvas/loadLevelScene'
import { lazyChunk } from '@/core/staleBuild'
import {
  BossRushResults,
  GrandTourResults,
  Countdown,
  GhostCrosshair,
  HUD,
  Intro,
  LevelSelectScreen,
  PauseScreen,
  preloadScreens,
  ResultsScreen,
  ScorePopups,
  SettingsScreen,
  WaveAnnouncement,
} from './lazyScreens'

const PerfPanel = lazy(() => import('@/perf/PerfPanel'))
const PhotoMode = lazy(() => import('@/ui/screens/PhotoMode'))
const importMotionFeatures = lazyChunk(() => import('./motionFeatures').then((mod) => mod.default))
/** Between two asks for the motion features: `LazyMotion` asks once, so its loader never gives up. */
const MOTION_FEATURES_RETRY_MS = 10_000
/**
 * framer-motion's animation features, fetched as App mounts (#861): the `m` elements start animating once they land.
 * Until then they sit at their `initial` (the title's invisible). A failed fetch reaches `app/staleReload.ts` through
 * `lazyChunk`, which reloads the page while it still serves the game (once per session, #888); until then it asks again.
 */
function loadMotionFeatures(): ReturnType<typeof importMotionFeatures> {
  return importMotionFeatures().catch(() =>
    new Promise((resolve) => setTimeout(resolve, MOTION_FEATURES_RETRY_MS)).then(loadMotionFeatures),
  )
}

/** Runs `fn` once the main thread is idle (a timer where `requestIdleCallback` is missing: Safari). */
function whenIdle(fn: () => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 3000 })
  else setTimeout(fn, 500)
}

/** PLAY / WORLDS fade the title to black (with a whoosh) over this long, then start the run / open level select. */
const TITLE_FADE_S = 0.4

const fadeVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
}

export default function App() {
  const phase = useGameStore((s) => s.phase)
  // A fresh results screen per run: a run ending while the last one's screen fades out must not bring that one back.
  const runId = useGameStore((s) => s.runId)
  const mode = useGameStore((s) => s.runMode.mode)
  const setPhase = useGameStore((s) => s.setPhase)
  const resuming = useGameStore((s) => s.phase === 'paused' && s.resuming)
  const photo = useGameStore((s) => s.photo)
  const [showSettings, setShowSettings] = useState(false)
  const [veiled, setVeiled] = useState(false)
  const veilTimer = useRef<number | undefined>(undefined)
  usePauseOnHidden()
  useGamepad()
  useHaptics()
  const reducedMotion = usePrefersReducedMotion()
  const inPlay = isLevelActive(phase)

  useEffect(() => {
    if (phase === 'title' || phase === 'levelSelect') return whenAudioReady(startTitleMusic)
    stopTitleMusic(true) // the level's music opens once its scene mounts; fade under it, not before (#168)
  }, [phase])
  useEffect(() => () => stopTitleMusic(), [])
  // The menus and the run's screens: once the level chunk is in (fetched under the poster), when the title is idle.
  useEffect(() => {
    void loadLevelScene().catch(() => {}).finally(() => whenIdle(preloadScreens))
  }, [])

  // The CSS mirrors its prefers-reduced-motion rules under html.reduce-motion for the in-game toggle.
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reducedMotion)
  }, [reducedMotion])

  useEffect(() => {
    if (phase !== 'title') setVeiled(false)
  }, [phase])
  useEffect(() => () => window.clearTimeout(veilTimer.current), [])

  function leaveTitle(then: () => void) {
    setVeiled(true)
    sfx().ui('whoosh')
    veilTimer.current = window.setTimeout(then, TITLE_FADE_S * 1000)
  }
  // One press from the title to the ride (#329): the player's next level, the worlds a button away.
  const playFromTitle = () => leaveTitle(() => useGameStore.getState().startNextRun('title'))
  const worldsFromTitle = () => leaveTitle(() => setPhase('levelSelect'))

  // Not over the intro's tour, the countdown over its end included: nothing to aim at yet.
  const touring = useSyncExternalStore(subscribeIntroClock, () => introStartedAt() !== null)
  const showCrosshair = phase === 'title' || phase === 'levelSelect' || (inPlay && phase !== 'intro' && !touring) || resuming
  useEffect(() => {
    const el = document.documentElement
    if (showCrosshair) {
      el.classList.add('playing-cursor')
    } else {
      el.classList.remove('playing-cursor')
    }
    return () => el.classList.remove('playing-cursor')
  }, [showCrosshair])

  // During play: no page scroll / pinch-zoom / text-selection gestures (touch).
  useEffect(() => {
    if (!inPlay) return
    const el = document.documentElement
    el.classList.add('is-playing')
    // iOS Safari ignores touch-action for pinch on some versions; block its gesture events.
    const block = (e: Event) => e.preventDefault()
    document.addEventListener('gesturestart', block)
    document.addEventListener('gesturechange', block)
    return () => {
      el.classList.remove('is-playing')
      document.removeEventListener('gesturestart', block)
      document.removeEventListener('gesturechange', block)
    }
  }, [inPlay])

  return (
    // Framer transitions (countdown, wave banner, screen fades) follow the toggle too, not only the OS setting.
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'never'}>
        <GameCanvas />

        <AnimatePresence mode="wait">
          {phase === 'title' && !showSettings && (
            <Screen
              key="title"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 1.05, filter: 'blur(8px)' }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
            >
              <TitleScreen onPlay={playFromTitle} onWorlds={worldsFromTitle} onSettings={() => setShowSettings(true)} />
            </Screen>
          )}

          {phase === 'levelSelect' && !showSettings && (
            <Screen key="levelSelect" {...fadeVariants} transition={{ duration: 0.3 }}>
              <LevelSelectScreen />
            </Screen>
          )}

          {phase === 'loading' && (
            <Screen key="loading" {...fadeVariants} transition={{ duration: 0.3 }}>
              <LoadingScreen />
            </Screen>
          )}

          {(phase === 'playing' || resuming) && (
            <Screen key="hud" {...fadeVariants} transition={{ duration: 0.2 }}>
              <HUD />
            </Screen>
          )}

          {phase === 'paused' && !resuming && !showSettings && !photo && (
            <Screen key="paused" {...fadeVariants} transition={{ duration: 0.2 }}>
              <PauseScreen onSettings={() => setShowSettings(true)} />
            </Screen>
          )}

          {phase === 'results' && (
            <Screen key={`results-${runId}`} {...fadeVariants} transition={{ duration: 0.4 }}>
              {mode === 'bossRush' ? <BossRushResults /> : mode === 'grandTour' ? <GrandTourResults /> : <ResultsScreen />}
            </Screen>
          )}
        </AnimatePresence>

        {phase === 'intro' && <Intro />}
        {(phase === 'countdown' || phase === 'playing' || resuming) && <Countdown />}

        {/* Black over everything from PLAY / WORLDS until the loading screen or level select has mounted under it. */}
        <AnimatePresence>
          {veiled && (
            <m.div
              key="veil"
              className="screen-veil"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: TITLE_FADE_S, ease: 'easeIn' } }}
              exit={{ opacity: 0, transition: { duration: 0.4, delay: 0.3, ease: 'easeOut' } }}
            />
          )}
        </AnimatePresence>

        {showSettings && <SettingsScreen onClose={() => setShowSettings(false)} />}

        {photo && (
          <Suspense fallback={null}>
            <PhotoMode />
          </Suspense>
        )}

        {!photo && <MuteButton />}

        {phase === 'playing' && <GhostCrosshair />}
        {showCrosshair && <Crosshair />}

        {phase === 'playing' && <ScorePopups />}
        {phase === 'playing' && <WaveAnnouncement />}

        {perfRequested() && (
          <Suspense fallback={null}>
            <PerfPanel />
          </Suspense>
        )}
      </MotionConfig>
    </LazyMotion>
  )
}
