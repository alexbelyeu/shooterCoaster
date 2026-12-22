import { useEffect, useState, useCallback, useRef } from 'react'
import { AnimatePresence } from 'framer-motion'
import Animated from '@/ui/Animated'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { eventBus } from '@/core/EventBus'
import { isFeedbackHeld } from '@/combat/hitFeedback'

interface ScorePopup {
  id: number
  score: number
  multiplier: number
  screenX: number
  screenY: number
  /** A penalty's warning (negative `score`, #518). */
  label?: string
  /** A boss defeat's (`EnemyKilledEvent.big`). */
  big: boolean
  /** An ice statue shot to pieces (Flash Freeze, #1381): its bonus under "Shatter!". */
  shatter: boolean
  /** A boss hit's (#2252): small, beside the weak point. */
  hit: boolean
  /** Test hold (`holdFeedback`): stays at full opacity until released. */
  held: boolean
}

let nextId = 0

const MAX_POPUPS = 6
/** Of them, boss hits': a fast gun's never push a kill's out. */
const MAX_HIT_POPUPS = 3
const POPUP_MS = 1000
/** A penalty's warning stays long enough to read. */
const LABELLED_POPUP_MS = 2000

/** The newest popups within both caps. */
function capPopups(popups: ScorePopup[]): ScorePopup[] {
  let extraHits = popups.filter((p) => p.hit).length - MAX_HIT_POPUPS
  const kept = extraHits > 0 ? popups.filter((p) => !p.hit || extraHits-- <= 0) : popups
  return kept.length > MAX_POPUPS ? kept.slice(kept.length - MAX_POPUPS) : kept
}

function popupClass(popup: ScorePopup): string {
  // A penalty, or a cost that takes no points (a whipper, #1391).
  if (popup.score < 0 || (popup.score === 0 && popup.label)) return 'score-popup score-popup--penalty'
  if (popup.shatter) return 'score-popup score-popup--shatter'
  if (popup.hit) return 'score-popup score-popup--hit'
  return popup.big ? 'score-popup score-popup--big' : 'score-popup'
}

/**
 * Renders floating score popups projected from 3D kill positions.
 * Listens to 'score-popup:screen' events: a kill's, a bystander hit's (a red penalty), belay duty's (#1391), a shattered statue's
 * or a boss hit's (#2252) popup at screen coords.
 * Batches rapid kills into a single state update to avoid AnimatePresence thrashing.
 */
export default function ScorePopups() {
  const [popups, setPopups] = useState<ScorePopup[]>([])
  const reducedMotion = usePrefersReducedMotion()
  const pendingRef = useRef<ScorePopup[]>([])
  const flushScheduled = useRef(false)
  const timeoutIdsRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const mountedRef = useRef(true)

  const handleKill = useCallback((data: unknown) => {
    const { screenX, screenY, multiplier, score, label, big = false, shatter = false, hit = false } = data as {
      screenX: number
      screenY: number
      multiplier: number
      score: number
      label?: string
      big?: boolean
      shatter?: boolean
      hit?: boolean
    }

    const id = nextId++
    pendingRef.current.push({ id, score, multiplier, screenX, screenY, label, big, shatter, hit, held: isFeedbackHeld() })

    // Schedule removal (re-armed while a test holds feedback)
    const remove = () => {
      if (!mountedRef.current) return
      if (isFeedbackHeld()) timeoutIdsRef.current.push(setTimeout(remove, POPUP_MS))
      else setPopups((prev) => prev.filter((p) => p.id !== id))
    }
    timeoutIdsRef.current.push(setTimeout(remove, label ? LABELLED_POPUP_MS : POPUP_MS))

    // Batch: flush pending popups once per microtask
    if (!flushScheduled.current) {
      flushScheduled.current = true
      queueMicrotask(() => {
        if (!mountedRef.current) return
        const batch = pendingRef.current
        pendingRef.current = []
        flushScheduled.current = false
        setPopups((prev) => capPopups([...prev, ...batch]))
      })
    }
  }, [])

  useEffect(() => {
    eventBus.on('score-popup:screen', handleKill)
    return () => {
      mountedRef.current = false
      for (const timeoutId of timeoutIdsRef.current) clearTimeout(timeoutId)
      timeoutIdsRef.current = []
      pendingRef.current = []
      flushScheduled.current = false
      eventBus.off('score-popup:screen', handleKill)
    }
  }, [handleKill])

  return (
    <div className="score-popups-container">
      <AnimatePresence>
        {popups.map((popup) => (
          <Animated
            key={popup.id}
            className={popupClass(popup)}
            // Reduced motion: it fades and grows where it ends, without the rise.
            from={{ opacity: 1, transform: `translate(${popup.screenX}px,${popup.screenY - (reducedMotion ? 60 : 0)}px) scale(.5)` }}
            to={{ opacity: popup.held ? 1 : 0, transform: `translate(${popup.screenX}px,${popup.screenY - 60}px) scale(1)` }}
            exit={{ opacity: 0 }}
            enter={{ duration: popup.label ? 1.9 : 0.9, ease: 'easeOut' }}
          >
            {popup.shatter && <span className="score-popup-shatter">Shatter!</span>}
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
