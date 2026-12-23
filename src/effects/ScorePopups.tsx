import { useEffect, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import Animated from '@/ui/Animated'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { eventBus } from '@/core/EventBus'
import { isFeedbackHeld } from '@/combat/hitFeedback'
import { popupClimb, trickPopupPlace, type TopBoard } from './hitPopupPlace'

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
  /** An ice statue shot to pieces (Flash Freeze, #1381): its bonus under "Shatter!". */
  shatter?: boolean
  /** A boss hit's (#2252): small, beside the weak point. */
  hit?: boolean
  /** A trick shot's (#2459): `label` is the showman's call, over the points. */
  trick?: number
}

interface PendingPopup extends ScorePopupEvent {
  id: number
  /** Test hold (`holdFeedback`): stays at full opacity until released. */
  held: boolean
}

/** With its climb, clear of the HUD's top boards (`popupClimb`). */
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
  if (popup.score < 0 || (popup.score === 0 && popup.label)) return 'score-popup score-popup--penalty'
  if (popup.trick) return 'score-popup score-popup--shatter score-popup--trick'
  if (popup.shatter) return 'score-popup score-popup--shatter'
  if (popup.hit) return 'score-popup score-popup--hit'
  return popup.big ? 'score-popup score-popup--big' : 'score-popup'
}

/**
 * What a popup keeps clear of: the Barker's and the boss's boards, a wave's card and its line. Those two hang in a fixed
 * strip, which has their top.
 */
function topBoards(): TopBoard[] {
  const boards = [...document.querySelectorAll<HTMLElement>('.hud-barker, .hud-boss')]
  const cards = [...document.querySelectorAll<HTMLElement>('.wave-banner, .wave-line')]
  return [...boards, ...cards.map(({ offsetWidth, offsetHeight, parentElement }) => ({ offsetWidth, offsetHeight, offsetTop: parentElement!.offsetTop }))]
}

/**
 * Renders floating score popups projected from 3D kill positions.
 * Listens to 'score-popup:screen' events: a kill's, a bystander hit's (a red penalty), belay duty's (#1391), a shattered statue's,
 * a trick shot's (#2459) or a boss hit's (#2252) popup at screen coords.
 * Batches rapid kills into a single state update to avoid AnimatePresence thrashing.
 */
export default function ScorePopups() {
  const [popups, setPopups] = useState<ScorePopup[]>([])
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    const timeouts: ReturnType<typeof setTimeout>[] = []
    let pending: PendingPopup[] = []
    const onPopup = (data: unknown) => {
      let popup = data as ScorePopupEvent
      if (popup.trick) popup = { ...popup, ...trickPopupPlace(popup.screenX, popup.screenY, innerWidth, innerHeight) }
      const id = nextId++
      // Schedule removal (re-armed while a test holds feedback)
      const remove = () => {
        if (isFeedbackHeld()) timeouts.push(setTimeout(remove, POPUP_MS))
        else setPopups((prev) => prev.filter((p) => p.id !== id))
      }
      timeouts.push(setTimeout(remove, popup.trick ? TRICK_POPUP_MS : popup.label ? LABELLED_POPUP_MS : POPUP_MS))

      // Batch: the first popup pending flushes them all in one microtask
      if (pending.push({ ...popup, id, held: isFeedbackHeld() }) === 1) {
        queueMicrotask(() => {
          const boards = topBoards()
          const batch = pending.map((p) => ({ ...p, ...popupClimb(p, innerWidth, boards) }))
          pending = []
          setPopups((prev) => capPopups([...prev, ...batch]))
        })
      }
    }
    eventBus.on('score-popup:screen', onPopup)
    return () => {
      for (const timeoutId of timeouts) clearTimeout(timeoutId)
      eventBus.off('score-popup:screen', onPopup)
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
            enter={{ duration: popup.label && !popup.trick ? 1.9 : 0.9, ease: 'easeOut' }}
          >
            {(popup.shatter || popup.trick) && <span className="score-popup-shatter">{popup.shatter ? 'Shatter!' : popup.label}</span>}
            {popup.score === 0 && popup.label ? popup.label : (
              <>
                {popup.score < 0 ? `−${-popup.score}` : `+${popup.score}`}
                {popup.label && !popup.trick && <span className="score-popup-label"> · {popup.label}</span>}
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
