import { useEffect, useLayoutEffect, useState } from 'react'
import Animated from '@/ui/Animated'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { eventBus } from '@/core/EventBus'
import { BYSTANDER_HIT_EVENT } from '@/combat/bystanders'
import { isFeedbackHeld, shooter } from '@/combat/hitFeedback'
import { HIT_POPUP, KILL_POPUP, SIGN_POPUP, boardBox, grown, overlap, popupBox, popupClimb, popupPlace, type Box, type PopupSize, type TopBoard } from './hitPopupPlace'

/** What 'score-popup:screen' carries. */
interface ScorePopupEvent {
  score: number
  multiplier: number
  screenX: number
  screenY: number
  /** A penalty's warning (negative `score`, #518), or what a bonus was for. */
  label?: string
  /** A boss defeat's, or a champion's or a prize's (`EnemyKilledEvent.big`). */
  big?: 'boss' | 'prize'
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
  size: PopupSize
}

/** With its place, clear of the crosshair and the HUD (`popupPlace`), or a boss hit's climb beside the weak point (`popupClimb`). */
type ScorePopup = PendingPopup & ReturnType<typeof popupClimb> & { leaving?: boolean }

let nextId = 0

const MAX_POPUPS = 6
/** Of them, boss hits': a fast gun's never push a kill's out. */
const MAX_HIT_POPUPS = 3
/** A popup is at full size this soon (s), stands solid until its `solidMs` (ms), then climbs and fades. */
const POP_IN_S = 0.12
const FADE_S = 0.35
/** A trick's call grows and fades slower: gone before the next one (`TRICK_GAP_S`). */
const TRICK_FADE_S = 0.9
const solidMs = ({ trick, size }: PendingPopup) => (trick ? 1300 : size === SIGN_POPUP ? 1400 : 560)
/** While a test holds feedback, how often a popup asks whether it may go (ms). */
const HELD_POLL_MS = 1000

const sizeOf = ({ hit, call, label, big }: ScorePopupEvent): PopupSize =>
  hit ? HIT_POPUP : call || label || big ? SIGN_POPUP : KILL_POPUP

/** The newest popups within both caps; a plain kill's goes before one with something to read. */
function capPopups(popups: ScorePopup[]): ScorePopup[] {
  let extraHits = popups.filter((p) => p.hit).length - MAX_HIT_POPUPS
  const kept = popups.filter((p) => !p.hit || extraHits-- <= 0)
  while (kept.length > MAX_POPUPS) kept.splice(Math.max(0, kept.findIndex((p) => p.size !== SIGN_POPUP)), 1)
  return kept
}

function popupClass(popup: ScorePopup): string {
  // A penalty, or a cost that takes no points (a whipper, #1391).
  const kind = popup.score < 0 || (popup.score === 0 && popup.label) ? 'penalty'
    : popup.trick ? 'shatter score-popup--trick'
    : popup.call ? 'shatter'
    : popup.hit ? 'hit'
    : popup.big ?? (popup.label ? 'named' : 'kill')
  return `score-popup score-popup--${kind}${popup.second && kind !== 'penalty' ? ' score-popup--second' : ''}`
}

/** What a popup keeps clear of: the Barker's and the boss's boards, a wave's card and its line (those two hang in a fixed strip that has their top), the don't-shoot hint. */
const topBoards = (): TopBoard[] =>
  Array.from(document.querySelectorAll<HTMLElement>('.hud-barker, .hud-boss, .hud-bystander-hint, .wave-banner, .wave-line'), ({ offsetWidth, offsetHeight, offsetTop, parentElement }) =>
    ({ offsetWidth, offsetHeight, offsetTop: offsetTop + parentElement!.offsetTop }))

/** What a popup never covers (#2513): the Showstopper's how-to line counts before it shows, since the trick may be the kill that earns it. */
const popupKeepOut = (): Box[] =>
  Array.from(document.querySelectorAll('.crosshair-svg, .hud-showstopper-hint'), (el) => {
    const { x, y, width, height } = el.getBoundingClientRect()
    return grown({ x, y, w: width, h: height }, el.matches('.crosshair-svg') ? width : 0)
  })

const boxOf = ({ size, screenX, startY }: ScorePopup): Box => popupBox(size, screenX, startY)

/** `popups` and the newly landed `batch`, each clear of the ones still up. */
function withPlaced(popups: ScorePopup[], batch: PendingPopup[], keepOut: Box[], boards: TopBoard[]): ScorePopup[] {
  const next = [...popups]
  for (const p of batch) {
    const taken = [...boards.map((board) => boardBox(board, innerWidth)), ...next.map(boxOf)]
    next.push({ ...p, ...(p.hit ? popupClimb(p.screenX, p.screenY, innerWidth, boards) : popupPlace(p.size, p.screenX, p.screenY, innerWidth, innerHeight, keepOut, taken)) })
  }
  return capPopups(next)
}

/** Moves a popup aside from under a card or the don't-shoot hint hung over it. */
function clearOfBoards(popup: ScorePopup, keepOut: Box[], boards: Box[]): ScorePopup {
  const { screenX, startY, size, hit, leaving } = popup
  if (hit || leaving || !boards.some((b) => overlap(boxOf(popup), b) > 0)) return popup
  return { ...popup, ...popupPlace(size, screenX + size.width / 2, startY + size.height / 2, innerWidth, innerHeight, keepOut, boards) }
}

/**
 * Renders floating score popups projected from 3D kill positions.
 * Listens to 'score-popup:screen' events: a kill's, a bystander hit's (a red penalty), belay duty's (#1391), a shattered statue's,
 * a trick shot's (#2459) or a boss hit's (#2252) popup at screen coords.
 * Batches rapid kills into a single state update.
 */
export default function ScorePopups() {
  const [popups, setPopups] = useState<ScorePopup[]>([])
  const [cardsHung, setCardsHung] = useState(0)
  const reducedMotion = usePrefersReducedMotion()

  // Counted in state so this runs in the commit that hangs the card, when it can be measured.
  useLayoutEffect(() => {
    if (cardsHung === 0) return
    const boards = topBoards().map((board) => boardBox(board, innerWidth))
    const keepOut = popupKeepOut()
    setPopups((prev) => (prev.length ? prev.map((p) => clearOfBoards(p, keepOut, boards)) : prev))
  }, [cardsHung])

  useEffect(() => {
    const timeouts: ReturnType<typeof setTimeout>[] = []
    let pending: PendingPopup[] = []
    const onPopup = (data: unknown) => {
      const event = data as ScorePopupEvent
      const size = sizeOf(event)
      const { screenX, screenY } = event
      // A plain kill's out of the frame: nothing there to point at.
      if (size === KILL_POPUP && (screenX < 0 || screenY < 0 || screenX > innerWidth || screenY > innerHeight)) return
      const popup: PendingPopup = { ...event, id: nextId++, second: shooter.now === 1, size }
      const after = (ms: number, then: () => void) => timeouts.push(setTimeout(then, ms))
      const leave = () => {
        if (isFeedbackHeld()) return after(HELD_POLL_MS, leave)
        setPopups((prev) => prev.map((p) => (p.id === popup.id ? { ...p, leaving: true } : p)))
        after((popup.trick ? TRICK_FADE_S : FADE_S) * 1000, () => setPopups((prev) => prev.filter((p) => p.id !== popup.id)))
      }
      after(solidMs(popup), leave)

      // Batch: the first popup pending flushes them all in one microtask
      if (pending.push(popup) === 1) {
        queueMicrotask(() => {
          const boards = topBoards()
          const keepOut = popupKeepOut()
          const batch = pending
          pending = []
          setPopups((prev) => withPlaced(prev, batch, keepOut, boards))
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
      {popups.map((popup) => {
        const { id, screenX, startY, endY, trick, leaving, score, label, call, multiplier } = popup
        const at = (y: number, scale: number) => `translate(${screenX}px,${y}px) scale(${scale})`
        return (
          <Animated
            key={id}
            className={popupClass(popup)}
            // Reduced motion: it grows and fades where it ends, without the rise.
            from={{ opacity: 1, transform: at(reducedMotion ? endY : startY, 0.5) }}
            to={{ opacity: leaving ? 0 : 1, transform: at(reducedMotion || trick || leaving ? endY : startY, 1) }}
            enter={{ duration: trick ? TRICK_FADE_S : leaving ? FADE_S : POP_IN_S, ease: 'easeOut' }}
          >
            {call && <span className="score-popup-shatter">{call}</span>}
            {score !== 0 && (score < 0 ? `−${-score}` : `+${score}`)}
            {label && <span className="score-popup-label">{label}</span>}
            {multiplier > 1 && !popup.hit && <span className="score-popup-combo">×{multiplier}</span>}
          </Animated>
        )
      })}
    </div>
  )
}
