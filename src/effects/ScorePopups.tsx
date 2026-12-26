import { useEffect, useLayoutEffect, useState } from 'react'
import { AnimatePresence } from '@/ui/Presence'
import Animated from '@/ui/Animated'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { eventBus } from '@/core/EventBus'
import { BYSTANDER_HIT_EVENT } from '@/combat/bystanders'
import { isFeedbackHeld, shooter } from '@/combat/hitFeedback'
import { TRICK_POPUP, boardBox, grown, overlap, popupClimb, trickPopupBox, trickPopupPlace, type Box, type TopBoard } from './hitPopupPlace'

/** What 'score-popup:screen' carries. */
interface ScorePopupEvent {
  score: number
  multiplier: number
  screenX: number
  screenY: number
  /** A penalty's warning (negative `score`, #518). */
  label?: string
  /** A boss defeat's (`EnemyKilledEvent.big`). */
  big?: boolean
  /** The showman's call over the points: "Shatter!" for an ice statue shot to pieces (Flash Freeze, #1381), or a trick shot's. */
  call?: string
  /** A boss hit's (#2252): small, beside the weak point. */
  hit?: boolean
  /** A trick shot's (#2459) points. */
  trick?: number
}

interface PendingPopup extends ScorePopupEvent {
  id: number
  /** The second player's (#2693), in their colour. */
  second: boolean
  /** Test hold (`holdFeedback`): stays at full opacity until released. */
  held: boolean
}

/** With its climb, clear of the HUD's top boards (`popupClimb`, `trickPopupPlace`). */
type ScorePopup = PendingPopup & ReturnType<typeof popupClimb>

let nextId = 0

const MAX_POPUPS = 6
/** Of them, boss hits': a fast gun's never push a kill's out. */
const MAX_HIT_POPUPS = 3
const POPUP_MS = 1000
/** A penalty's warning stays long enough to read. */
const LABELLED_POPUP_MS = 2000
/** A trick's call stands at full strength this long, then fades: gone before the next one (`TRICK_GAP_S`). */
const TRICK_POPUP_MS = 1300

/** The newest popups within both caps. */
function capPopups(popups: ScorePopup[]): ScorePopup[] {
  let extraHits = popups.filter((p) => p.hit).length - MAX_HIT_POPUPS
  const kept = extraHits > 0 ? popups.filter((p) => !p.hit || extraHits-- <= 0) : popups
  return kept.length > MAX_POPUPS ? kept.slice(kept.length - MAX_POPUPS) : kept
}

function popupClass(popup: ScorePopup): string {
  // A penalty, or a cost that takes no points (a whipper, #1391).
  const kind = popup.score < 0 || (popup.score === 0 && popup.label) ? 'penalty'
    : popup.trick ? 'shatter score-popup--trick'
    : popup.call ? 'shatter'
    : popup.hit ? 'hit'
    : popup.big ? 'big' : ''
  return `score-popup score-popup--${kind}${popup.second && kind !== 'penalty' ? ' score-popup--second' : ''}`
}

/** What a popup keeps clear of: the Barker's and the boss's boards, a wave's card and its line (those two hang in a fixed strip that has their top), the don't-shoot hint. */
const topBoards = (): TopBoard[] =>
  Array.from(document.querySelectorAll<HTMLElement>('.hud-barker, .hud-boss, .hud-bystander-hint, .wave-banner, .wave-line'), ({ offsetWidth, offsetHeight, offsetTop, parentElement }) =>
    ({ offsetWidth, offsetHeight, offsetTop: offsetTop + parentElement!.offsetTop }))

/** What a trick's call keeps clear of (#2513): the Showstopper's how-to line counts before it shows, since the trick may be the kill that earns it. */
const trickKeepOut = (): Box[] =>
  Array.from(document.querySelectorAll('.crosshair-svg, .hud-showstopper-hint'), (el) => {
    const { x, y, width, height } = el.getBoundingClientRect()
    return grown({ x, y, w: width, h: height }, el.matches('.crosshair-svg') ? width : 0)
  })

const placeTrick = (x: number, y: number, boards: TopBoard[]) =>
  trickPopupPlace(x, y, innerWidth, innerHeight, trickKeepOut(), boards.map((board) => boardBox(board, innerWidth)))

/** Moves a trick's call aside from under a card or the don't-shoot hint hung over it. */
function clearOfBoards(popup: ScorePopup, boards: TopBoard[]): ScorePopup {
  const { screenX, startY, trick } = popup
  if (!trick || !boards.some((b) => overlap(trickPopupBox(screenX, startY), boardBox(b, innerWidth)) > 0)) return popup
  return { ...popup, ...placeTrick(screenX + TRICK_POPUP.width / 2, startY + TRICK_POPUP.height / 2, boards) }
}

/**
 * Renders floating score popups projected from 3D kill positions.
 * Listens to 'score-popup:screen' events: a kill's, a bystander hit's (a red penalty), belay duty's (#1391), a shattered statue's,
 * a trick shot's (#2459) or a boss hit's (#2252) popup at screen coords.
 * Batches rapid kills into a single state update to avoid AnimatePresence thrashing.
 */
export default function ScorePopups() {
  const [popups, setPopups] = useState<ScorePopup[]>([])
  const [cardsHung, setCardsHung] = useState(0)
  const reducedMotion = usePrefersReducedMotion()

  // Counted in state so this runs in the commit that hangs the card, when it can be measured.
  useLayoutEffect(() => {
    if (cardsHung === 0) return
    const boards = topBoards()
    setPopups((prev) => (prev.some((p) => p.trick) ? prev.map((p) => clearOfBoards(p, boards)) : prev))
  }, [cardsHung])

  useEffect(() => {
    const timeouts: ReturnType<typeof setTimeout>[] = []
    let pending: PendingPopup[] = []
    const onPopup = (data: unknown) => {
      const popup = data as ScorePopupEvent
      const id = nextId++
      // Schedule removal (re-armed while a test holds feedback)
      const remove = () => {
        if (isFeedbackHeld()) timeouts.push(setTimeout(remove, POPUP_MS))
        else setPopups((prev) => prev.filter((p) => p.id !== id))
      }
      timeouts.push(setTimeout(remove, popup.trick ? TRICK_POPUP_MS : popup.label ? LABELLED_POPUP_MS : POPUP_MS))

      // Batch: the first popup pending flushes them all in one microtask
      if (pending.push({ ...popup, id, second: shooter.now === 1, held: isFeedbackHeld() }) === 1) {
        queueMicrotask(() => {
          const boards = topBoards()
          const batch = pending.map((p) => ({
            ...p,
            ...(p.trick ? placeTrick(p.screenX, p.screenY, boards) : popupClimb(p, innerWidth, boards)),
          }))
          pending = []
          setPopups((prev) => capPopups([...prev, ...batch]))
        })
      }
    }
    const onCard = () => setCardsHung((n) => n + 1)
    eventBus.on('score-popup:screen', onPopup)
    eventBus.on('wave:announce', onCard)
    eventBus.on('wave:incoming', onCard)
    eventBus.on(BYSTANDER_HIT_EVENT, onCard)
    return () => {
      for (const timeoutId of timeouts) clearTimeout(timeoutId)
      eventBus.off('score-popup:screen', onPopup)
      eventBus.off('wave:announce', onCard)
      eventBus.off('wave:incoming', onCard)
      eventBus.off(BYSTANDER_HIT_EVENT, onCard)
    }
  }, [])

  return (
    <div className="score-popups-container">
      <AnimatePresence>
        {popups.map((popup) => (
          <Animated
            key={popup.id}
            className={popupClass(popup)}
            // Reduced motion: it fades and grows where it ends, without the rise.
            from={{ opacity: 1, transform: `translate(${popup.screenX}px,${reducedMotion ? popup.endY : popup.startY}px) scale(.5)` }}
            to={{ opacity: popup.held || popup.trick ? 1 : 0, transform: `translate(${popup.screenX}px,${popup.endY}px) scale(1)` }}
            exit={{ opacity: 0 }}
            enter={{ duration: popup.label ? 1.9 : 0.9, ease: 'easeOut' }}
          >
            {popup.call && <span className="score-popup-shatter">{popup.call}</span>}
            {popup.score === 0 && popup.label ? popup.label : (
              <>
                {popup.score < 0 ? `−${-popup.score}` : `+${popup.score}`}
                {popup.label && <span className="score-popup-label"> · {popup.label}</span>}
              </>
            )}
            {popup.multiplier > 1 && !popup.hit && (
              <span className="score-popup-combo">×{popup.multiplier}</span>
            )}
          </Animated>
        ))}
      </AnimatePresence>
    </div>
  )
}
