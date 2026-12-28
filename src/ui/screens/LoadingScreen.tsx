import { useEffect, useRef, useState } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { phaseAfterLoading } from '@/store/startPhase'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { giveUpRun } from '@/app/giveUpRun'
import { loadLevelScene } from '@/canvas/loadLevelScene'
import { loadPlayScreens } from '@/app/lazyScreens'
import { isAudioReady } from '@/audio/AudioEngine'
import { prepareSfx } from '@/audio/sfx'
import { beatLoad, loadFraction, loadMoves, pendingStage, reportLoad, type LoadStage } from '@/core/loadProgress'
import { createLoadWatchdog, stalledStage } from '@/core/loadWatchdog'
import { reloadIntoRide } from '@/app/rideAgain'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { FairBoard } from '@/ui/Fair'
import { dropEarlierPresses } from '@/input/pointerInput'
import LevelPostcard from './LevelPostcard'
import ShootingGallery from './ShootingGallery'

/**
 * Frames of the finished level drawn under the screen before it lifts: the first frames that draw the whole level
 * (the warm-up hid it) are its slowest.
 */
const SETTLE_FRAMES = 3

const DOWNLOAD_FAILED = "This ride didn't download. Check your connection, then try again."
const DOWNLOAD_STALLED = "Part of this ride hasn't turned up. Check your connection, then try again."
const SETUP_STALLED = "The ride stopped halfway through setting up. Try again and we'll build it from scratch."

function StalledPlates() {
  const again = useRef<HTMLButtonElement>(null)
  useEffect(() => again.current?.focus({ preventScroll: true }), [])
  return (
    <div className="loading-plates">
      <button ref={again} className="fair-plate fair-go" onClick={reloadIntoRide}>
        Try again
      </button>
      <button className="fair-plate" onClick={() => useGameStore.getState().setPhase('title')}>
        Back to the title
      </button>
    </div>
  )
}

/**
 * The run's loading screen (#674): a fair board with the level's postcard and name over a gilt track filling for what
 * it waits on (`core/loadProgress.ts`: the level chunk, the scene's mount, the whole shader warm-up and, once audio is
 * unlocked, the SFX bake and the score's start). It ends once all of it is done and the level has drawn, so nothing heavy runs in the intro or the
 * countdown after it. A load that stops (`core/loadWatchdog.ts`, #2254) says so and offers Try again and the way back,
 * until it moves again; a failed download (`app/giveUpRun.ts`, #2990) brings up the same board for good. When only the
 * audio has stopped, the ride starts and the sound joins when it can.
 * Targets to shoot cross the board meanwhile (`ShootingGallery`, #2733); no press here reaches the ride.
 */
export default function LoadingScreen() {
  const levelId = useGameStore((s) => s.currentLevel)
  const level = levelId ? getLevelConfig(levelId) : undefined
  const bar = useRef<HTMLDivElement>(null)
  const [stalled, setStalled] = useState<LoadStage | null>(null)
  const failed = useGameStore((s) => s.downloadFailed)
  const problem = failed ? DOWNLOAD_FAILED : stalled && (stalled === 'chunk' ? DOWNLOAD_STALLED : SETUP_STALLED)

  useEffect(() => {
    let live = true
    // The level core, then the level's world chunk (#862), and the run's screens (HUD, countdown, results:
    // `app/lazyScreens.tsx`). A failure brings up the board (`giveUpRun`).
    const biome = levelId ? getLevelConfig(levelId)?.biome : undefined
    if (biome) {
      const beat = () => beatLoad(levelId)
      const world = loadLevelScene().then((core) => {
        beat()
        return core.loadWorld(biome)
      })
      // `LevelAudio` asks for the same bake once the scene has mounted, seconds later on a slow device, and shares this one.
      world.then(
        ({ ambience }) => {
          if (live && isAudioReady()) void prepareSfx(levelId, biome, ambience, useGameStore.getState().runVariant)
        },
        () => {},
      )
      Promise.all([world.then(beat), loadPlayScreens().then(beat)]).then(
        () => live && reportLoad(levelId, 'chunk', 1),
        (err: unknown) => {
          if (live && useGameStore.getState().phase === 'loading') giveUpRun(err)
        },
      )
    }
    const dog = createLoadWatchdog()
    let audioLate = false
    let settled = 0
    let frame = 0
    const tick = (now: number) => {
      const s = useGameStore.getState()
      if (s.phase !== 'loading' || s.currentLevel !== levelId || s.downloadFailed) return
      const skip = audioLate || !isAudioReady() ? 'audio' : undefined
      if (bar.current) bar.current.style.transform = `scaleX(${loadFraction(skip)})`
      const waitingOn = pendingStage(skip) ?? (s.sceneReady ? null : 'shaders')
      const stuck = waitingOn && stalledStage(dog, now, loadMoves(), waitingOn)
      if (stuck === 'audio') audioLate = true
      else setStalled(stuck)
      settled = waitingOn === null ? settled + 1 : 0
      if (settled > SETTLE_FRAMES) s.setPhase(phaseAfterLoading(s.skipIntro, prefersReducedMotion()))
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      live = false
      cancelAnimationFrame(frame)
    }
  }, [levelId])

  useEffect(() => dropEarlierPresses, [])

  return (
    <div
      className="loading-screen"
      data-no-fire
      {...(problem
        ? { role: 'alertdialog', 'aria-modal': true, 'aria-labelledby': 'loading-stalled-title', 'aria-describedby': 'loading-stalled-text' }
        : { role: 'status', 'aria-label': `Loading ${level?.name ?? 'level'}` })}
    >
      <FairBoard className="loading-card" shadowClassName="loading-board-shadow fair-arrive">
        {level && <LevelPostcard biome={level.biome} />}
        <h2 id="loading-stalled-title" className="fair-title loading-name">{level?.name}</h2>
        {level && !problem && <p className="loading-desc">{level.description}</p>}
        {problem && <p id="loading-stalled-text" className="loading-desc">{problem}</p>}
        {!problem && <ShootingGallery />}
        <div className="loading-bar" aria-hidden="true">
          <div ref={bar} className="loading-bar-fill" />
        </div>
        {problem && <StalledPlates />}
      </FairBoard>
    </div>
  )
}
