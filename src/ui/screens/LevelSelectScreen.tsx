import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type Ref } from 'react'
import { ruleKey, useGameStore } from '@/store/useGameStore'
import { getAllLevels } from '@/levels/LevelRegistry'
import { formatRushTime } from '@/levels/bossRush'
import type { BiomeType } from '@/types/level'
import { DAY_MS, dailyKey, dailyLevel, msUntilNextUtcDay } from '@/levels/daily'
import { dailyMode, type DailyRule } from '@/levels/dailyRules'
import { buildDailyCard, type DailyCard } from './dailyCard'
import { biomeTheme } from '@/ui/theme'
import { MuteToggle } from '@/ui/MuteButton'
import { FairBoard, FairMedal, FairStar, FairStars } from '@/ui/Fair'
import { levelMedals } from '@/levels/medals'
import { bookCount } from '@/levels/spotted'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { prepareSfx, sfx } from '@/audio/sfx'
import { e2eLevelSelect, isE2E } from '@/testing/e2eState'
import { keepStills } from '@/sw/worldStills'
import { loadLevelScene } from '@/canvas/loadLevelScene'
import EndingScreen from './EndingScreen'
import LevelPostcard from './LevelPostcard'
import PassSetup from './PassSetup'
import SpottersBook from './SpottersBook'
import { GUN_FINISHES, finishOpen, gunFinish, type FinishCount, type GunFinish } from '@/combat/gunFinish'
import { useSettingsStore } from '@/store/useSettingsStore'
import { nextRule, slotStep } from './ruleSwitch'
import { buildPrizeShelf, shelfLine, type PrizeShelf } from './prizeShelf'
import {
  STARS_PER_LEVEL,
  buildRushCard,
  buildTourCard,
  buildLevelCards,
  medalsLine,
  nextLevelIndex,
  isNavKey,
  navigateCards,
  totalStars,
  wallColumns,
  worldStill,
  type RushCard,
  type TourCard,
  type LevelCard,
} from './levelSelectModel'
import { turnedRide } from '@/levels/environments/nightPreset'
import { fmt } from '@/ui/fmt'

/** A phone, upright or on its side: rides first (#3016), on the same query as LevelSelectScreen.css. */
const phoneWall = window.matchMedia('(max-width: 600px), (max-height: 520px)')

/** A phone held upright: one board a row, each with a prize ticket of its own; the same query as the stylesheet's. */
const uprightPhone = window.matchMedia('(max-width: 600px)')
/** Room for the next ride's open medal ticket and the ride after it. A phone's browser bars take it (#3327). */
const ticketRoom = window.matchMedia('(min-height: 800px)')

function useMatches(query: MediaQueryList): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => query.matches)
}

/** Card expand + fade before the run starts. */
const LAUNCH_MS = 300

/** The local date on the card ("Sat, Oct 31"); the run itself is the UTC day's, which the hint explains. */
const dateFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function rolloverHint(dateKey: string): string {
  return `Same run for everyone today. New Daily Run at 00:00 UTC (${timeFmt.format(Date.parse(dateKey) + DAY_MS)} your time)`
}

const DENIED_SHAKE: Keyframe[] = [
  { transform: 'translateX(0)' },
  { transform: 'translateX(-6px)' },
  { transform: 'translateX(6px)' },
  { transform: 'translateX(-3px)' },
  { transform: 'translateX(0)' },
]

/** Today's UTC day key, turning over at midnight UTC while the screen stays open. */
function useUtcDayKey(): string {
  const [key, setKey] = useState(() => dailyKey(new Date()))
  useEffect(() => {
    // A little past midnight, so the new key is already today's when it fires.
    const id = window.setTimeout(() => setKey(dailyKey(new Date())), msUntilNextUtcDay(Date.now()) + 50)
    return () => window.clearTimeout(id)
  }, [key])
  return key
}

/** The level select, or the campaign's ending over it (#2464), which closes onto it. */
export default function LevelSelectScreen() {
  const ending = useGameStore((s) => s.ending !== null)
  return ending ? <EndingScreen /> : <LevelWall />
}

function LevelWall() {
  const startRun = useGameStore((s) => s.startRun)
  const startMode = useGameStore((s) => s.startMode)
  const setPhase = useGameStore((s) => s.setPhase)
  const endingSeen = useGameStore((s) => s.endingSeen)
  const savedScores = useGameStore((s) => s.savedScores)
  const savedRuleScores = useGameStore((s) => s.savedRuleScores)
  const leaderboards = useGameStore((s) => s.leaderboards)
  const savedMedals = useGameStore((s) => s.savedMedals)
  const isLevelUnlocked = useGameStore((s) => s.isLevelUnlocked)
  const savedDaily = useGameStore((s) => s.savedDaily)
  const dailyStreak = useGameStore((s) => s.dailyStreak)
  const stampCard = useGameStore((s) => s.stampCard)

  const [worlds] = useState(() => isE2E ? e2eLevelSelect.worlds(getAllLevels()) : getAllLevels())
  const cards = useMemo(
    () => buildLevelCards(worlds, savedScores, isLevelUnlocked, leaderboards, savedMedals, levelMedals),
    [worlds, savedScores, isLevelUnlocked, leaderboards, savedMedals],
  )
  const today = useUtcDayKey()
  const daily = useMemo(
    () => buildDailyCard(new Date(today), getAllLevels(), savedDaily, dailyStreak, stampCard),
    [today, savedDaily, dailyStreak, stampCard],
  )
  const dailyIndex = cards.length
  const rushIndex = dailyIndex + 1
  const tourIndex = rushIndex + 1
  const total = totalStars(cards)
  const shelf = useMemo(() => buildPrizeShelf(cards), [cards])
  const bossRushBest = useGameStore((s) => s.bossRushBest)
  const bossRushUnlocked = useGameStore((s) => s.bossRushUnlocked)
  const rush = useMemo(
    () => buildRushCard(getAllLevels(), (id) => savedScores[id]?.stars ?? 0, { unlocked: bossRushUnlocked, best: bossRushBest }),
    [savedScores, bossRushUnlocked, bossRushBest],
  )
  const grandTourBest = useGameStore((s) => s.grandTourBest)
  const grandTourUnlocked = useGameStore((s) => s.grandTourUnlocked)
  const tour = useMemo(
    () => buildTourCard(getAllLevels(), (id) => savedScores[id]?.stars ?? 0, { unlocked: grandTourUnlocked, best: grandTourBest }),
    [savedScores, grandTourUnlocked, grandTourBest],
  )

  const [launching, setLaunching] = useState<string | null>(null)
  /** Cards whose turned-over ride is switched on (#829): what their next launch rides. */
  const [nightPicks, setNightPicks] = useState<ReadonlySet<string>>(() => new Set())
  /** The house rule called on a card (#2516), for its next launch: gone once this screen is. */
  const [rulePicks, setRulePicks] = useState<Readonly<Record<string, DailyRule | undefined>>>({})
  const [focusIndex, setFocusIndex] = useState(() => nextLevelIndex(cards, useGameStore.getState().lastLevel))
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([])
  /** The pass-the-gun board (#2623) is up in the wall's place, opened on this world. */
  const [passOn, setPassOn] = useState<string | null>(null)
  const passRef = useRef<HTMLButtonElement>(null)
  /** The spotter's book (#2656) is open in the wall's place, at this world. */
  const [bookAt, setBookAt] = useState<string | null>(null)
  const bookRef = useRef<HTMLButtonElement>(null)
  const book = useMemo(() => bookCount(getAllLevels(), savedMedals), [savedMedals])
  const [endingAsked, setEndingAsked] = useState(false)
  const launchTimer = useRef<number | undefined>(undefined)
  /** The open ride whose medals the prize ticket over the grid shows: the focused card, when it is one. */
  const prizeCard = cards[focusIndex]?.unlocked ? cards[focusIndex] : null

  const phone = useMatches(phoneWall)
  const upright = useMatches(uprightPhone)
  /** An upright phone's open prize tickets (#3145): the next ride's to begin with, where there is room. Opening one leaves the others, or the board under the finger would jump. */
  const [tickets, setTickets] = useState<ReadonlySet<string>>(() => new Set(ticketRoom.matches ? [cards[focusIndex].id] : []))

  // Mount only: start keyboard players on the next level to play, and a phone with its board in sight.
  useEffect(() => {
    const next = cardRefs.current[focusIndex]
    next?.focus({ preventScroll: true })
    const board = next?.querySelector('.level-board')
    if (phone && board && board.getBoundingClientRect().bottom > window.innerHeight) board.scrollIntoView({ block: 'center' })
    void prepareSfx(null, 'themePark')
    keepStills(getAllLevels().map((l) => worldStill(l.id))).catch(() => {}) // no worker or storage here: the drawings stay
  }, [])

  /** A mouse moved over a card selects it, as the arrow keys do. On move, not enter: keys that scroll the wall bring another card under a resting mouse. */
  function pointTo(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (e.pointerType !== 'mouse' || launching || i === focusIndex) return
    setFocusIndex(i)
    cardRefs.current[i]?.focus({ preventScroll: true })
  }

  function back() {
    sfx().ui('back')
    setPhase('title')
  }

  useEffect(() => () => window.clearTimeout(launchTimer.current), [])

  // The night park is drawn from the level core. The phase is checked too: after Back this screen stays mounted through its fade.
  useEffect(() => {
    if (!endingAsked || launching) return
    let waiting = true
    loadLevelScene().then(
      () => {
        const { phase, setEnding } = useGameStore.getState()
        if (waiting && phase === 'levelSelect') setEnding('opening')
      },
      () => setEndingAsked(false),
    )
    return () => {
      waiting = false
    }
  }, [endingAsked, launching])

  function closeBook() {
    sfx().ui('back')
    setBookAt(null)
    requestAnimationFrame(() => bookRef.current?.focus())
  }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || launching || passOn !== null) return
      if (bookAt === null) back()
      else closeBook()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [launching, passOn, bookAt])

  function launch(key: string, start: () => void) {
    sfx().ui('launch')
    setLaunching(key)
    launchTimer.current = window.setTimeout(start, LAUNCH_MS)
  }

  function select(i: number) {
    if (launching) return
    if (i === dailyIndex) {
      // Today's key at the tap, not the card's: the screen may have been open since before midnight UTC.
      const dateKey = dailyKey(new Date())
      launch('daily', () => startRun(dailyLevel(dateKey), { mode: dailyMode(dateKey), day: dateKey }))
      return
    }
    if (i === rushIndex) {
      if (rush.unlocked) launch('bossRush', () => startMode('bossRush', 'select'))
      else deny(i)
      return
    }
    if (i === tourIndex) {
      if (tour.unlocked) launch('grandTour', () => startMode('grandTour', 'select'))
      else deny(i)
      return
    }
    const card = cards[i]
    if (!card) return
    if (!card.unlocked) {
      deny(i)
      return
    }
    const rule = rulePicks[card.id]
    if (rule) {
      launch(card.id, () => startRun(card.id, { mode: { mode: 'campaign', rule } }))
      return
    }
    const variant = card.turned && nightPicks.has(card.id) ? 'night' : 'day'
    launch(card.id, () => startRun(card.id, { variant }))
  }

  function deny(i: number) {
    sfx().ui('back')
    if (!prefersReducedMotion()) cardRefs.current[i]?.animate(DENIED_SHAKE, { duration: 280, easing: 'ease-out' })
  }

  /** A card rides under one thing at a time: the Night Ride's switch and a called rule each take the other off. */
  function pick(id: string, night: boolean, rule?: DailyRule) {
    if (launching) return
    sfx().ui('select')
    setNightPicks((picks) => {
      const next = new Set(picks)
      if (night) next.add(id)
      else next.delete(id)
      return next
    })
    setRulePicks((picks) => ({ ...picks, [id]: rule }))
  }

  function setTicket(i: number, open: boolean) {
    const id = cards[i]?.id
    if (!id) return
    setTickets((was) => {
      const next = new Set(was)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
    if (open) requestAnimationFrame(() => cardRefs.current[i]?.closest('.level-slot')?.scrollIntoView({ block: 'nearest' }))
  }

  function onGridKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // A held Enter from the title's PLAY must not click straight through to a level.
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      return
    }
    if (!isNavKey(e.key) || launching) return
    e.preventDefault()
    if (endingSeen && e.target instanceof Element) {
      const slot = [...(e.target.closest('.level-slot')?.querySelectorAll('button') ?? [])]
      const step = slot[slotStep(slot.findIndex((el) => el === e.target), slot.length, e.key)]
      if (step) {
        sfx().ui('select')
        step.focus()
        return
      }
    }
    const rects = cardRefs.current.map((el) => {
      const r = el?.getBoundingClientRect()
      return { x: r?.left ?? 0, y: r?.top ?? 0, width: r?.width ?? 0, height: r?.height ?? 0 }
    })
    const next = navigateCards(rects, focusIndex, e.key)
    if (next !== focusIndex) sfx().ui('select')
    else if (e.key === 'ArrowUp') {
      focusFinishes()
      return
    } else if (e.key === 'ArrowDown') {
      passRef.current?.focus()
      return
    }
    setFocusIndex(next)
    cardRefs.current[next]?.focus()
    if (upright) setTicket(next, true)
  }

  if (passOn !== null) {
    const open = cards.filter((c) => c.unlocked)
    return (
      <PassSetup
        worlds={open.map(({ id, name, turned }) => ({ id, name, turned: nightPicks.has(id) ? turned?.name : undefined }))}
        first={passOn}
        onBack={() => {
          sfx().ui('back')
          setPassOn(null)
          requestAnimationFrame(() => passRef.current?.focus())
        }}
      />
    )
  }

  if (bookAt !== null) return <SpottersBook first={bookAt} onBack={closeBook} />

  /** The world a page under the wall opens on: the focused card's, or the next to play. */
  const pageWorld = () => (prizeCard ?? cards[nextLevelIndex(cards, useGameStore.getState().lastLevel)]).id

  const prizes = <PrizeShelfRow shelf={shelf} />
  const ending = endingSeen && (
    <button className="fair-plate level-select-ending" disabled={!!launching} onClick={() => setEndingAsked(true)}>
      The Ending
    </button>
  )

  return (
    <div className={`level-select fair-stage${launching ? ' is-launching' : ''}`} data-wall={wallColumns(cards.length)}>
      <header className="level-select-header">
        <button className="fair-plate level-select-back" onClick={back} disabled={!!launching}>
          Back
        </button>
        <h2 className="fair-title">Pick a ride</h2>
        <div className="level-select-corner">
          <p className="level-select-total" data-stars={total.earned} aria-label={`${total.earned} of ${total.max} stars`}>
            <FairStar earned /> {total.earned} / {total.max}
          </p>
          <MuteToggle className="fair-plate level-select-sound" />
        </div>
        {!phone && prizes}
        <GunFinishes stars={total.earned} stamps={stampCard.best} onLeave={() => cardRefs.current[focusIndex]?.focus()} />
        {!phone && ending}
      </header>

      {/* The focused ride's medals (#978) on one prize ticket over the grid, where no card is (#1057); an upright phone hangs each under its board. */}
      <div className="level-feats level-prizes" data-level={prizeCard?.id} aria-hidden="true">
        {prizeCard && (
          <>
            <span className="level-prizes-name">{prizeCard.name}</span>
            <Feats medals={prizeCard.medals} />
          </>
        )}
      </div>

      <div className="level-grid" role="group" aria-label="Levels" onKeyDown={onGridKeyDown}>
        {cards.map((card, i) => {
          const ruleOpen = endingSeen && card.unlocked && savedScores[card.id] !== undefined
          const rule = ruleOpen ? rulePicks[card.id] : undefined
          const night = rule ? rule.variant === 'night' : !!card.turned && nightPicks.has(card.id)
          const turned = night ? turnedRide(card.biome) : undefined
          const description = rule ? `House rule: ${rule.line}` : (night && card.nightDescription) || turned?.line || card.description
          const best = rule ? (savedRuleScores[ruleKey(card.id, rule)]?.score ?? 0) : card.bestScore
          const initials = rule ? null : card.bestInitials
          const opens = card.unlockedBy ? `Opens with a star on ${card.unlockedBy}` : 'Not open yet'
          const classes = ['level-card']
          if (!card.unlocked) classes.push('locked')
          if (launching === card.id) classes.push('is-selected')
          if (turned?.to === 'night') classes.push('is-night')
          if (rule) classes.push('has-rule')
          const board = (
            <button
              key={card.id}
              ref={(el) => {
                cardRefs.current[i] = el
              }}
              type="button"
              className={classes.join(' ')}
              data-level={card.id}
              data-locked={card.unlocked ? undefined : 'true'}
              style={{ '--plate': biomeTheme(card.biome).accent } as CSSProperties}
              tabIndex={i === focusIndex ? 0 : -1}
              aria-disabled={!card.unlocked}
              aria-label={
                card.unlocked
                  ? `${card.name}${turned ? `, ${turned.name}` : ''}. ${description}. ${card.stars} of ${STARS_PER_LEVEL} stars${best > 0 ? `, best ${best}${initials ? ` by ${initials}` : ''}` : ''}, ${medalsLine(card.medals)}`
                  : `${card.name}. ${card.description}. ${opens}`
              }
              onFocus={() => setFocusIndex(i)}
              onPointerMove={(e) => pointTo(e, i)}
              onClick={() => select(i)}
            >
              <FairBoard as="span" className="level-board" shadowClassName="level-board-shadow">
                <LevelPostcard
                  biome={card.biome}
                  boarded={!card.unlocked}
                  turned={turned}
                  still={card.unlocked ? worldStill(card.id) : null}
                />
                <span className="level-plate">{card.name}</span>
                <span className="level-card-body">
                  <span className="level-card-desc">{description}</span>
                  {card.unlocked ? (
                    <span className="level-card-meta">
                      <FairStars earned={card.stars} label={`${card.stars} of ${STARS_PER_LEVEL} stars`} />
                      <span className="level-card-best">
                        {best > 0 ? `Best ${fmt(best)}` : rule ? 'No best under it yet' : 'Not ridden yet'}
                        {best > 0 && initials && (
                          <span className="level-card-initials">{initials}</span>
                        )}
                      </span>
                      <span className="level-medals" aria-hidden="true">
                        {card.medals.map((m) => (
                          <span key={m.id} className="level-medal" data-medal={m.id} data-earned={m.earned} title={`${m.name}. ${m.line}`}>
                            <FairMedal earned={m.earned} />
                          </span>
                        ))}
                      </span>
                    </span>
                  ) : (
                    <span className="level-card-locked-hint">{opens}</span>
                  )}
                </span>
              </FairBoard>
            </button>
          )
          const hasTicket = upright && card.unlocked
          if (!card.turned && !ruleOpen && !hasTicket) return board
          const ticketOpen = tickets.has(card.id)
          // The turned-over ride's sun/moon switch (#1057) sits on the board's top corner, beside the button: a button can't hold another.
          return (
            <div key={card.id} className="level-slot">
              {board}
              {ruleOpen && (
                <button
                  type="button"
                  className="level-rule"
                  aria-label={`House rule on ${card.name}: ${rule?.line ?? 'none'}`}
                  title={rule ? `House rule: ${rule.line}` : 'Call a house rule'}
                  data-rule={rule?.id ?? 'none'}
                  disabled={!!launching}
                  onFocus={() => setFocusIndex(i)}
                  onClick={() => pick(card.id, false, nextRule(card.id, rule))}
                >
                  <span>Rule</span>
                </button>
              )}
              {card.turned && (
                <button
                  type="button"
                  role="switch"
                  className="level-night"
                  aria-checked={night}
                  aria-label={card.turned.name}
                  title={`${card.turned.name} ${night ? 'on' : 'off'}`}
                  data-light={night === (card.turned.to === 'night') ? 'moon' : 'sun'}
                  data-night={card.id}
                  disabled={!!launching}
                  onClick={() => pick(card.id, !night)}
                >
                  <SunMoon />
                </button>
              )}
              {hasTicket && (
                <button
                  type="button"
                  className="level-medals-plate"
                  aria-label={`Medals on ${card.name}`}
                  aria-expanded={ticketOpen}
                  disabled={!!launching}
                  onFocus={() => setFocusIndex(i)}
                  onClick={() => {
                    sfx().ui('select')
                    setTicket(i, !ticketOpen)
                  }}
                >
                  <span>Medals</span>
                </button>
              )}
              {hasTicket && ticketOpen && (
                <div className="level-feats" role="img" aria-label={medalsLine(card.medals)}>
                  <Feats medals={card.medals} />
                </div>
              )}
            </div>
          )
        })}
        <div className="level-booth">
          <DailyCardButton
            card={daily}
            ref={(el) => {
              cardRefs.current[dailyIndex] = el
            }}
            focused={focusIndex === dailyIndex}
            selected={launching === 'daily'}
            onFocus={() => setFocusIndex(dailyIndex)}
            onClick={() => select(dailyIndex)}
          />
          <RushCardButton
            {...rush}
            ref={(el) => {
              cardRefs.current[rushIndex] = el
            }}
            focused={focusIndex === rushIndex}
            selected={launching === 'bossRush'}
            onFocus={() => setFocusIndex(rushIndex)}
            onClick={() => select(rushIndex)}
          />
          <TourCardButton
            {...tour}
            ref={(el) => {
              cardRefs.current[tourIndex] = el
            }}
            focused={focusIndex === tourIndex}
            selected={launching === 'grandTour'}
            onFocus={() => setFocusIndex(tourIndex)}
            onClick={() => select(tourIndex)}
          />
        </div>
      </div>

      {phone && prizes}

      <div
        className="level-select-foot"
        onKeyDown={(e) => {
          if (!isNavKey(e.key)) return
          e.preventDefault()
          if (e.key === 'ArrowUp') cardRefs.current[focusIndex]?.focus()
          else if (e.key !== 'ArrowDown') {
            const plates = [...e.currentTarget.querySelectorAll('button')]
            const step = e.key === 'ArrowLeft' || e.key === 'Home' ? plates.length - 1 : 1
            plates[(plates.findIndex((plate) => plate === e.target) + step) % plates.length]?.focus()
          }
        }}
      >
        <button
          ref={passRef}
          type="button"
          className="fair-plate level-select-pass"
          disabled={!!launching}
          onClick={() => {
            sfx().ui('select')
            setPassOn(pageWorld())
          }}
        >
          Pass the Gun <span>2 to 4 players, one after the other</span>
        </button>
        <button
          ref={bookRef}
          type="button"
          className="fair-plate level-select-pass level-select-book"
          disabled={!!launching}
          onClick={() => {
            sfx().ui('select')
            setBookAt(pageWorld())
          }}
        >
          Spotter's Book <span>{book.found} of {book.total} found</span>
        </button>
        {phone && ending}
      </div>
    </div>
  )
}

/** A ride's medals with their feats, as a prize ticket lists them. */
function Feats({ medals }: { medals: LevelCard['medals'] }) {
  return medals.map((m) => (
    <span key={m.id} className="level-feat" data-earned={m.earned}>
      <FairMedal earned={m.earned} />
      <span className="level-feat-name">{m.name}</span>
      <span className="level-feat-line">{m.line}</span>
    </span>
  ))
}

/** The switch's two faces, the sun and the moon; the one the ride is under (`data-light`) sits on a raised tile. */
function SunMoon() {
  return (
    <>
      <svg className="level-night-sun" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" />
        <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
      </svg>
      <svg className="level-night-moon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15.5 3.5a8.5 8.5 0 1 0 5 12.5 7 7 0 0 1-5-12.5z" />
      </svg>
    </>
  )
}

interface TicketButtonProps {
  ref: Ref<HTMLButtonElement>
  focused: boolean
  selected: boolean
  onFocus: () => void
  onClick: () => void
}

/** Today's Daily Run: a ticket rather than a ride board, its stub torn off along the perforation. */
function DailyCardButton({ card, ref, focused, selected, onFocus, onClick }: TicketButtonProps & { card: DailyCard }) {
  const date = dateFmt.format(new Date())
  const best = card.bestScore > 0 ? `Best today ${fmt(card.bestScore)}` : 'Not played yet'
  const desc = card.rule ? `${card.levelName}. House rule: ${card.rule}` : `${card.levelName}, the same ride for everyone today`
  const streak = card.streak > 0 ? `${card.streak}-day streak` : null
  const stamped = `${card.week.filter((b) => b.state === 'stamped').length} of 7 stamped${card.gold ? ', gold' : ''}`
  return (
    <button
      ref={ref}
      type="button"
      className={`level-card level-card-daily${selected ? ' is-selected' : ''}`}
      data-daily={card.dateKey}
      tabIndex={focused ? 0 : -1}
      title={rolloverHint(card.dateKey)}
      aria-label={`Daily Run, ${date}: ${desc}. ${best}${streak ? `, ${streak}` : ''}. ${stamped}`}
      onFocus={onFocus}
      onClick={onClick}
    >
      <span className="level-ticket fair-notched">
        <span className="level-ticket-stub">
          <span className="level-ticket-title">Daily Run</span>
          <span className="level-ticket-date">{date}</span>
          {card.gold && (
            <span className="gold-stamp">
              <FairStar earned />
            </span>
          )}
        </span>
        <LevelPostcard biome={card.biome} still={worldStill(card.levelId)} />
        <span className="level-card-body">
          <span className="level-card-desc">{desc}</span>
          <span className="stamp-card">
            {card.week.map(({ key, state, biome }, i) => (
              <span key={key} className="stamp-box" data-stamp={state} data-today={key === card.dateKey} style={{ '--plate': biomeTheme(biome).accent } as CSSProperties}>
                {state === 'stamped' ? <FairStar earned /> : state === 'missed' ? '×' : 'MTWTFSS'[i]}
              </span>
            ))}
          </span>
          <span className="level-card-meta">
            <span className="level-card-best">{best}</span>
            {streak && <span className="level-card-streak">{streak}</span>}
          </span>
        </span>
      </span>
    </button>
  )
}

interface ModeTicketProps extends TicketButtonProps {
  /** `rush` or `tour`: the ticket's class (`level-card-<kind>`), its `data-<kind>` open / locked and its picture. */
  kind: 'rush' | 'tour'
  title: string
  /** The stub's line: how many stages. */
  count: string
  /** What the mode is, on the open ticket and in its label. */
  desc: string
  biome: BiomeType
  unlocked: boolean
  /** What the locked ticket waits on. */
  opens: string
  bestLine: string
}

/** A mode the stars open: the Daily Run's ticket, shut until every level has as many as the mode asks. */
function ModeTicket({ kind, title, count, desc, biome, unlocked, opens, bestLine, ref, focused, selected, onFocus, onClick }: ModeTicketProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={`level-card level-card-${kind}${unlocked ? '' : ' locked'}${selected ? ' is-selected' : ''}`}
      {...{ [`data-${kind}`]: unlocked ? 'open' : 'locked' }}
      tabIndex={focused ? 0 : -1}
      aria-disabled={!unlocked}
      aria-label={unlocked ? `${title}: ${desc}. ${bestLine}` : `${title}: locked. ${opens}`}
      onFocus={onFocus}
      onClick={onClick}
    >
      <span className="level-ticket fair-notched">
        <span className="level-ticket-stub">
          <span className="level-ticket-title">{title}</span>
          <span className="level-ticket-date">{count}</span>
        </span>
        <LevelPostcard biome={biome} still={worldStill(kind)} />
        <span className="level-card-body">
          {unlocked ? (
            <>
              <span className="level-card-desc">{desc}</span>
              <span className="level-card-meta">
                <span className="level-card-best">{bestLine}</span>
              </span>
            </>
          ) : (
            <span className="level-card-locked-hint">{opens}</span>
          )}
        </span>
      </span>
    </button>
  )
}

/** Boss Rush (#1011): every boss back to back against the clock. */
function RushCardButton({ bosses, best, ...rest }: TicketButtonProps & RushCard) {
  return (
    <ModeTicket
      {...rest}
      kind="rush"
      title="Boss Rush"
      count={`${bosses} bosses`}
      desc="Every boss, against the clock"
      bestLine={best === null ? 'No time yet' : `Best ${formatRushTime(best)}`}
    />
  )
}

/** The Grand Tour (#1299): every world's ride back to back on one score. */
function TourCardButton({ worlds, best, ...rest }: TicketButtonProps & TourCard) {
  return (
    <ModeTicket
      {...rest}
      kind="tour"
      title="Grand Tour"
      count={`${worlds} worlds`}
      desc="Every ride back to back, one score"
      bestLine={best === null ? 'No score yet' : `Best ${fmt(best)}`}
    />
  )
}

/** The prize booth's shelf (#2225): a prize on a hook for every star and Hidden Gold won, bare hooks for the rest. */
function PrizeShelfRow({ shelf }: { shelf: PrizeShelf }) {
  return (
    <section className="prize-shelf" data-won={shelf.won} data-gold={shelf.gold}>
      <p className="prize-shelf-line">{shelfLine(shelf)}</p>
      <ul className="prize-shelf-hooks" style={{ '--wide-row': Math.ceil(shelf.hooks.length / 2) } as CSSProperties} aria-hidden="true">
        {shelf.hooks.map((hook, i) => (
          <li key={i} className="prize-hook" data-prize={hook.prize ?? undefined} data-spare={hook.spare || undefined} />
        ))}
      </ul>
    </section>
  )
}

/** Focuses the picked finish, or the plate its row opens from. */
function focusFinishes(first = '.gun-finish-plate') {
  const shown = [...document.querySelectorAll<HTMLElement>(`${first}, .gun-finish[aria-checked="true"]`)].filter((el) => el.offsetParent)
  shown[0]?.focus()
}

/** The booth's gun finishes (#2560), a row that opens from a plate on the wall layout, a tablet and a phone: the won ones to pick from, the rest with the stars or the week's stamps they take. */
function GunFinishes({ onLeave, ...has }: FinishCount & { onLeave: () => void }) {
  const picked = gunFinish(useSettingsStore((s) => s.gunFinish))
  const [open, setOpen] = useState(false)

  /** The grid's arrows end at the finishes and start again from them, so a gamepad gets both ways. */
  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (e.key === 'Escape' && open) {
      e.stopPropagation() // or the screen goes back to the title
      setOpen(false)
      focusFinishes()
    }
    if (!isNavKey(e.key)) return
    const onPlate = e.target === e.currentTarget.firstChild
    if (onPlate && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return // a gamepad then steps to the header's next plate, as Tab does
    e.preventDefault()
    if (e.key === 'ArrowUp') return focusFinishes()
    if (e.key === 'ArrowDown') return onPlate && open ? focusFinishes('.gun-finish') : onLeave()
    const step = e.key === 'ArrowLeft' ? 'previousElementSibling' : 'nextElementSibling'
    let to = document.activeElement?.[step] // a locked finish is a disabled button, which can't take focus: step over it
    while (to instanceof HTMLButtonElement && to.disabled) to = to[step]
    if (to instanceof HTMLElement) to.focus()
  }

  return (
    <section
      className="gun-finishes"
      tabIndex={-1} // a press on a locked gun keeps the row open
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button className="fair-plate gun-finish-plate" aria-expanded={open} aria-label="Gun finish" title="Gun finish" onClick={() => setOpen(!open)}>
        <GunIcon finish={picked} />
      </button>
      <div className="gun-finish-row" role="radiogroup" aria-label="Gun finish">
        <p className="prize-shelf-line">{picked.name}</p>
        {GUN_FINISHES.map((f) => {
          const locked = !finishOpen(f, has)
          return (
            <button
              key={f.id}
              type="button"
              className="gun-finish"
              role="radio"
              aria-checked={f === picked}
              aria-label={locked ? `${f.name}, ${f.price ?? `${f.stars} stars`}` : f.name}
              title={f.name}
              data-finish={f.id}
              data-price={f.price}
              disabled={locked}
              onClick={() => {
                sfx().ui('select')
                useSettingsStore.getState().setGunFinish(f.id)
              }}
            >
              <GunIcon finish={f} />
              {locked && (
                <span>
                  {f.price ?? (
                    <>
                      <FairStar earned /> {f.stars}
                    </>
                  )}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function GunIcon({ finish: { body, dark, accent } }: { finish: GunFinish }) {
  return (
    <svg viewBox="0 0 32 16" aria-hidden="true">
      <path fill={dark} d="M23 9h5l2 7h-5zM29 5h3v3.5h-3z" />
      <path fill={body} d="M4 5.5 17 4v6L4 8.5zM17 3h12v8H17z" />
      <path fill={accent} d="M0 2.5l5 3v3l-5 3zM7.5 5H10v4H7.5zM12.5 4.5H15v5h-2.5z" />
    </svg>
  )
}
