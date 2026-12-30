import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence } from '@/ui/Presence'
import Animated from '@/ui/Animated'
import { eventBus } from '@/core/EventBus'
import { WAVE_CARD_SECONDS, type WaveCardSize } from '@/entities/spawning/waveCard'
import { FairBoard } from '@/ui/Fair'
import { WAVE_CARD_CALL, WAVE_LINE_CALL, useCallRefused } from './callStage'

const LEAVE_SECONDS = 0.2

interface Notice {
  text: string
  /** Not the text: a label shown again gets its own full time. */
  id: number
}

/** One size of notice in its place: sets it, and draws it for its time. */
function useNotice(size: WaveCardSize, className: string) {
  const [notice, setNotice] = useState<Notice | null>(null)
  const refused = useCallRefused(size === 'card' ? WAVE_CARD_CALL : WAVE_LINE_CALL, notice !== null)
  useEffect(() => {
    if (!notice) return
    // Dropped, not held: room made late would show it for a blink.
    // Only its own notice: on a slow page this can fire before a newer one has rendered.
    const timer = setTimeout(() => setNotice((up) => (up === notice ? null : up)), refused ? 0 : (WAVE_CARD_SECONDS[size] - LEAVE_SECONDS) * 1000)
    return () => clearTimeout(timer)
  }, [notice, size, refused])
  const draw = (children: ReactNode) => !refused && (
    <AnimatePresence>
      {notice && (
        // One key for every notice: a new one takes the old one's place at once, even mid-fade, rather than standing beside it (#3098).
        <Animated key="notice" className={className} to={{ opacity: 1 }} exit={{ opacity: 0 }} leave={{ duration: LEAVE_SECONDS }}>
          {/* Keyed per notice, so a new card drops in from its hook. */}
          <Fragment key={notice.id}>{children}</Fragment>
        </Animated>
      )}
    </AnimatePresence>
  )
  return [notice?.text, setNotice, draw] as const
}

/** A wave's name, as the show card or the small line (`waveCardSize`), each in its own place so a line never takes a card down. */
export default function WaveAnnouncement() {
  const [card, setCard, drawCard] = useNotice('card', 'wave-banner')
  const [line, setLine, drawLine] = useNotice('line', 'wave-line fair-over-ride')
  const [tells, setTells] = useState(0)

  useEffect(() => {
    let id = 0
    const show = (label: unknown, size: unknown) => {
      if (label) (size === 'line' ? setLine : setCard)({ text: label as string, id: ++id })
    }
    const incoming = (label: unknown, size: unknown) => {
      setTells((n) => n + 1)
      show(label, size)
    }
    const announce = (label: unknown, size: unknown, told: unknown) => {
      if (!told) show(label, size)
    }
    const offs = [
      eventBus.on('wave:announce', announce),
      eventBus.on('wave:incoming', incoming),
    ]
    return () => offs.forEach((off) => off())
  }, [setCard, setLine])

  return (
    <>
      {/* Keyed per tell so each one restarts the CSS flash. */}
      {tells > 0 && <div key={tells} className="wave-tell" aria-hidden />}
      <div className="wave-announcement">
        {drawCard(
          <FairBoard className="wave-card" shadowClassName="wave-card-shadow fair-hook">
            <span className="wave-banner-text fair-title">{card}</span>
          </FairBoard>,
        )}
      </div>
      <div className="wave-announcement wave-announcement--line">{drawLine(line)}</div>
    </>
  )
}
