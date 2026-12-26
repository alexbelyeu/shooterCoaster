import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { sfx } from '@/audio/sfx'
import { getAllLevels } from '@/levels/LevelRegistry'
import { useGameStore } from '@/store/useGameStore'
import { FairBoard } from '@/ui/Fair'
import { TurnPlate } from '@/ui/TurnPlate'
import { isHeldActivation, menuFocus } from '@/ui/menuFocus'
import { bookSpread, type BookEntry } from './spottersBook'
import art from './spottersBook.svg?no-inline'

interface Props {
  /** The world the book opens at. */
  first: string
  /** Its Back plate; Escape is the level wall's own. */
  onBack: () => void
}

/** The spotter's book (#2656), in the level wall's place: a spread per world, what it hides drawn and named once it is shot, a shape and a hint before. */
export default function SpottersBook({ first, onBack }: Props) {
  const levels = getAllLevels()
  const [at, setAt] = useState(() => Math.max(0, levels.findIndex((l) => l.id === first)))
  const saved = useGameStore((s) => s.savedMedals)
  const nextRef = useRef<HTMLButtonElement>(null)
  const level = levels[at]
  const entries = bookSpread(level, saved[level.id])
  const half = Math.ceil(entries.length / 2)

  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true })
  }, [])

  function turn(step: number) {
    sfx().ui('select')
    setAt((i) => (i + step + levels.length) % levels.length)
  }

  /** Left and right turn the page wherever the focus is, up and down move it along the plates. */
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // The Enter that opened the book, still held, must not turn its pages.
    if (isHeldActivation(e.key, e.repeat)) e.preventDefault()
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      // Prevented, so the gamepad's D-pad (which steps focus when the key is left alone) only turns the page.
      e.preventDefault()
      turn(e.key === 'ArrowLeft' ? -1 : 1)
    } else {
      const plates = [...e.currentTarget.querySelectorAll('button')]
      const next = menuFocus(plates.indexOf(e.target as HTMLButtonElement), e.key, plates.length)
      if (next === null) return
      e.preventDefault()
      plates[next].focus()
    }
  }

  return (
    <div className="results-screen fair-stage" onKeyDown={onKeyDown}>
      <FairBoard className="book" shadowClassName="book-shadow fair-arrive" role="region" aria-labelledby="book-title">
        <button type="button" className="fair-plate book-back" onClick={onBack}>
          Back
        </button>
        <h2 id="book-title" className="fair-title">
          Spotter's Book
        </h2>
        <div className="pass-world">
          <TurnPlate step={-1} onTurn={turn} />
          <p aria-live="polite" data-world={level.id}>
            {level.name}
            <span>
              {entries.filter((e) => e.found).length} of {entries.length} found
            </span>
          </p>
          <TurnPlate ref={nextRef} step={1} onTurn={turn} />
        </div>
        <div className="book-spread">
          <Page entries={entries.slice(0, half)} />
          <Page entries={entries.slice(half)} />
        </div>
      </FairBoard>
    </div>
  )
}

function Page({ entries }: { entries: readonly BookEntry[] }) {
  return (
    <ul className="book-page">
      {entries.map(({ spot, found, name, line, art: id }) => (
        <li key={spot} className="book-spot" data-spot={spot} data-found={found}>
          <svg viewBox="0 0 120 80" aria-hidden="true">
            <use href={`${art}#${id}`} />
          </svg>
          <strong>{name}</strong>
          {line}
        </li>
      ))}
    </ul>
  )
}
