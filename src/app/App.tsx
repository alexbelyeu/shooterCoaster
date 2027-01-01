import { lazy, Suspense, useState, useEffect, useRef, useSyncExternalStore } from 'react'
import { AnimatePresence } from '@/ui/Presence'
import GameCanvas from '@/canvas/GameCanvas'
import { useGameStore } from '@/store/useGameStore'
import { isLevelActive } from '@/store/startPhase'
import { dismissPoster, posterShown } from '@/app/poster'
import { takePlayPress } from '@/app/rideAgain'
import { isReloading } from '@/app/staleReload'
import TitleScreen from '@/ui/screens/TitleScreen'
import { introStartedAt, subscribeIntroClock } from '@/core/introShot'
import LoadingScreen from '@/ui/screens/LoadingScreen'
import GraphicsGoneScreen, { type GraphicsGone } from '@/ui/screens/GraphicsGoneScreen'
import MuteButton from '@/ui/MuteButton'
import Crosshair from '@/combat/Crosshair'
import { startTitleMusic, stopTitleMusic } from '@/audio/titleMusic'
import { sfx } from '@/audio/sfx'
import { whenAudioReady } from '@/audio/AudioEngine'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { pauseRun, usePauseOnHidden } from './usePauseOnHidden'
import { useGamepad } from '@/input/gamepadInput'
import { useHaptics } from '@/input/useHaptics'
import Animated, { type Timing } from '@/ui/Animated'
import { perfRequested } from '@/perf/perfFlag'
import { loadLevelScene } from '@/canvas/loadLevelScene'
import { savesData } from '@/core/savesData'
import { whenIdle } from '@/core/whenIdle'
import {
  BossRushResults,
  GrandTourResults,
  Countdown,
  GhostCrosshair,
  TogetherResults,
  HUD,
  Intro,
  LevelSelectScreen,
  PassResults,
  PauseScreen,
  preloadScreens,
  ResultsScreen,
  ScorePopups,
  SettingsScreen,
  WaveAnnouncement,
} from './lazyScreens'

const PerfPanel = lazy(() => import('@/perf/PerfPanel'))
const PhotoMode = lazy(() => import('@/ui/screens/PhotoMode'))
/** PLAY / WORLDS fade the title to black (with a whoosh) over this long, then start the run / open level select. */
const TITLE_FADE_S = 0.4

/** A screen's fade in and out, `duration` seconds each way. */
const fade = (duration: number) => ({ from: { opacity: 0 }, to: { opacity: 1 }, exit: { opacity: 0 }, enter: { duration } satisfies Timing })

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
  const [gone, setGone] = useState<GraphicsGone | null>(null)
  // The results are all DOM: they stay up, initials and all, until the player leaves them.
  const goneShown = gone !== null && phase !== 'results'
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
    if (savesData()) return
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
    veilTimer.current = window.setTimeout(() => {
      // A poster still up goes behind the black, or the next screen fades in under it.
      dismissPoster()
      then()
    }, TITLE_FADE_S * 1000)
  }
  // One press from the title to the ride (#329): the player's next level or the dare a shared link brought, the worlds a button away.
  const playFromTitle = (takeDare: boolean) =>
    leaveTitle(() => {
      // The reloaded title starts the kept press's ride: one started here would go with this page.
      if (isReloading()) return
      takePlayPress()
      const { startDare, startNextRun } = useGameStore.getState()
      if (takeDare) startDare()
      else startNextRun('title')
    })
  const worldsFromTitle = () => leaveTitle(() => setPhase('levelSelect'))

  // Not over the intro's tour, the countdown over its end included: nothing to aim at yet.
  const touring = useSyncExternalStore(subscribeIntroClock, () => introStartedAt() !== null)
  const showCrosshair =
    !goneShown && (phase === 'title' || phase === 'levelSelect' || (inPlay && phase !== 'intro' && !touring) || resuming)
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

  function onGraphicsGone(kind: GraphicsGone) {
    pauseRun()
    setGone(kind)
  }
  const canvas = <GameCanvas onGraphicsGone={onGraphicsGone} />

  if (goneShown) {
    return (
      <>
        {canvas}
        <GraphicsGoneScreen gone={gone} />
      </>
    )
  }

  return (
    <>
      {canvas}

      {/* Before the HUD, whose fade wrapper is a layer of its own at 0: points go under its signs (#2941). */}
      {phase === 'playing' && <ScorePopups />}

      <AnimatePresence wait>
        {phase === 'title' && !showSettings && (
          <Animated
            key="title"
            className="title-layer"
            from={!posterShown() && { opacity: 0 }}
            to={{ opacity: 1 }}
            exit={{ opacity: 0, transform: 'scale(1.05)', filter: 'blur(8px)' }}
            enter={{ duration: 0.3 }}
          >
            <TitleScreen onPlay={playFromTitle} onWorlds={worldsFromTitle} onSettings={() => setShowSettings(true)} />
          </Animated>
        )}

        {phase === 'levelSelect' && !showSettings && (
          <Animated key="levelSelect" {...fade(0.3)}>
            <LevelSelectScreen />
          </Animated>
        )}

        {phase === 'loading' && (
          <Animated key="loading" {...fade(0.3)}>
            <LoadingScreen />
          </Animated>
        )}

        {(phase === 'playing' || resuming) && (
          <Animated key="hud" {...fade(0.2)}>
            <HUD />
          </Animated>
        )}

        {phase === 'paused' && !resuming && !showSettings && !photo && (
          <Animated key="paused" {...fade(0.2)}>
            <PauseScreen onSettings={() => setShowSettings(true)} />
          </Animated>
        )}

        {phase === 'results' && (
          <Animated key={`results-${runId}`} {...fade(0.4)}>
            {mode === 'bossRush' ? <BossRushResults /> : mode === 'grandTour' ? <GrandTourResults /> : mode === 'pass' ? <PassResults /> : mode === 'together' ? <TogetherResults /> : <ResultsScreen />}
          </Animated>
        )}
      </AnimatePresence>

      {phase === 'intro' && <Intro />}
      {(phase === 'countdown' || phase === 'playing' || resuming) && <Countdown />}

      {/* Black over everything from PLAY / WORLDS until the loading screen or level select has mounted under it. */}
      <AnimatePresence>
        {veiled && (
          <Animated
            key="veil"
            className="screen-veil"
            from={{ opacity: 0 }}
            to={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            enter={{ duration: TITLE_FADE_S, ease: 'easeIn' }}
            leave={{ duration: 0.4, delay: 0.3, ease: 'easeOut' }}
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

      {phase === 'playing' && <WaveAnnouncement />}

      {perfRequested() && (
        <Suspense fallback={null}>
          <PerfPanel />
        </Suspense>
      )}
    </>
  )
}
