import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { getAllLevels } from '@/levels/LevelRegistry'
import { bindings, matchesKey } from '@/input/bindings'
import { sfx } from '@/audio/sfx'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { biomeTheme } from '@/ui/theme'
import { FairBoard, FairStars } from '@/ui/Fair'
import LevelPostcard from './LevelPostcard'
import { worldStill } from './levelSelectModel'
import { ENDING_PAGES, endingFigures } from './ending'

/** Opens on the park as it is if its night hasn't drawn by then. */
const OPEN_ANYWAY_MS = 8000
const NOT_A_SKIP = ['Shift', 'Control', 'Alt', 'Meta', 'Tab']

/** The campaign's ending (#2464) over the title park at night; with reduced motion, one still page that waits for the player. */
export default function EndingScreen() {
  const still = usePrefersReducedMotion()
  const open = useGameStore((s) => s.ending === 'open')
  const [figures] = useState(() => {
    const s = useGameStore.getState()
    return endingFigures(getAllLevels(), s.savedScores, { rush: s.bossRushUnlocked, tour: s.grandTourUnlocked })
  })
  const [index, setIndex] = useState(0)
  const { page, seconds } = ENDING_PAGES[index]
  const levelsRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const { setEnding } = useGameStore.getState()
    if (open && still) return
    const id = window.setTimeout(
      () => {
        if (!open) setEnding('open')
        else if (index < ENDING_PAGES.length - 1) setIndex(index + 1)
        else setEnding(null)
      },
      open ? seconds * 1000 : OPEN_ANYWAY_MS,
    )
    return () => window.clearTimeout(id)
  }, [open, still, index, seconds])

  function leave() {
    sfx().ui('back')
    useGameStore.getState().setEnding(null)
  }

  // Hidden until the night has drawn, and a hidden button takes no focus.
  useEffect(() => {
    if (open) levelsRef.current?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The key that opened the ending, still held, must not click the button focused since.
      if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault()
      if (e.repeat || NOT_A_SKIP.includes(e.key) || matchesKey(bindings(), 'mute', e.key)) return
      // The level select mounts under this very key press: it must not act on it too.
      e.preventDefault()
      e.stopPropagation()
      leave()
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [])

  const shows = (p: typeof page) => still || page === p

  return (
    <div className="ending" role="dialog" aria-label="The ending" data-page={still ? 'still' : page} data-open={open} onClick={leave}>
      {shows('goodnight') && (
        <div className="ending-goodnight fair-arrive">
          <h2 className="fair-title">Goodnight, all!</h2>
          <p className="fair-over-ride">You rode {figures.worlds.length} worlds and beat the last boss of the lot. The fair can close for the night.</p>
        </div>
      )}

      {shows('worlds') && (
        <ul className="ending-worlds" style={{ '--worlds': figures.worlds.length, '--pass': `${ENDING_PAGES[1].seconds}s` } as CSSProperties}>
          {figures.worlds.map((w) => (
            <li key={w.id} style={{ '--plate': biomeTheme(w.biome).accent } as CSSProperties}>
              <LevelPostcard biome={w.biome} still={worldStill(w.id)} />
              <span className="level-plate">{w.name}</span>
              <FairStars earned={w.stars} label={`${w.stars} of 3 stars`} />
              <span className="ending-best">Best {w.best}</span>
            </li>
          ))}
        </ul>
      )}

      {shows('left') && (
        <FairBoard className="ending-board" shadowClassName="fair-arrive">
          <h2 className="fair-title">Same time tomorrow?</h2>
          <p className="ending-total">
            {figures.stars} of {figures.maxStars} stars and {figures.points} points
          </p>
          <ul className="ending-left">
            {figures.left.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </FairBoard>
      )}

      <button ref={levelsRef} className={`fair-plate ending-levels${shows('left') ? ' fair-go' : ''}`}>
        Levels
      </button>
    </div>
  )
}
