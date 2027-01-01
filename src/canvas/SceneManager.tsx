import { Component, lazy, startTransition, Suspense, useEffect, useState, type ReactNode } from 'react'
import { giveUpRun } from '@/app/giveUpRun'
import { posterCovers } from '@/app/poster'
import { onPlayPress, playPressWaiting } from '@/app/rideAgain'
import { houseRule, useGameStore } from '@/store/useGameStore'
import { getLevelConfig } from '@/levels/LevelRegistry'
import TitleScene from './TitleScene'
import PostEffects, { type BloomSettings } from './post/PostEffects'
import { TITLE_GRADE } from './post/colourGrade'
import { atmosphereFor } from '@/levels/environments/nightPreset'
import { loadLevelScene } from './loadLevelScene'

let LevelScene = lazy(loadLevelScene)

/**
 * A level chunk that failed to load ends the run (`app/giveUpRun.ts`), with a fresh `lazy` and no remembered world failure
 * (#889), so the next start fetches again.
 */
class LevelSceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: unknown) {
    LevelScene = lazy(loadLevelScene)
    // A failed world (#889): the core is in, and it forgets the failure before the player can start again.
    loadLevelScene().then((core) => core.forgetWorldFailures(), () => {})
    giveUpRun(err)
    this.setState({ failed: false })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

const LEVEL_BLOOM: BloomSettings = { threshold: 0.9, intensity: 0.6 }
/** The title's sunset dolly looks into the sun: a higher threshold keeps the sky from blooming over the wheel. */
const TITLE_BLOOM: BloomSettings = { threshold: 0.85, intensity: 0.75 }

export default function SceneManager() {
  const phase = useGameStore((s) => s.phase)
  const currentLevel = useGameStore((s) => s.currentLevel)
  const variant = useGameStore((s) => s.runVariant)
  const mirror = useGameStore((s) => houseRule(s.runMode)?.mirror === true)
  const downloadFailed = useGameStore((s) => s.downloadFailed)

  const wanted = phase === 'title' || phase === 'levelSelect' || downloadFailed || !currentLevel ? null : currentLevel
  // A scene swap renders in a transition (#597): React builds the next scene a few milliseconds at a time over
  // several frames, while the old one keeps drawing, instead of in one long frame.
  const [level, setLevel] = useState(wanted)
  useEffect(() => startTransition(() => setLevel(wanted)), [wanted])
  // PLAY pressed while the poster hides the title's scene (#3377): drawing it first would hold the ride up behind shaders
  // nobody will see. Once a level has been up, the title's scene is wanted again.
  const [skipTitle, setSkipTitle] = useState(playPressWaiting)
  useEffect(() => onPlayPress(() => posterCovers() && setSkipTitle(true)), [])
  useEffect(() => {
    if (level || downloadFailed) setSkipTitle(false)
  }, [level, downloadFailed])
  const biome = level ? getLevelConfig(level)?.biome : undefined
  const atmosphere = biome && atmosphereFor(biome, variant)

  return (
    <>
      {level ? (
        <LevelSceneBoundary>
          <Suspense fallback={null}>
            <LevelScene levelId={level} />
          </Suspense>
        </LevelSceneBoundary>
      ) : (
        !skipTitle && <TitleScene />
      )}
      <PostEffects
        bloom={level ? LEVEL_BLOOM : TITLE_BLOOM}
        grade={atmosphere ? atmosphere.grade : TITLE_GRADE}
        heatShimmer={atmosphere ? atmosphere.heatShimmer === true : false}
        mirror={level !== null && mirror}
      />
    </>
  )
}
