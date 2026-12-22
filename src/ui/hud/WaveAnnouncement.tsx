import { useEffect, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import Animated from '@/ui/Animated'
import { eventBus } from '@/core/EventBus'
import { WAVE_CARD_SECONDS, type WaveCardSize } from '@/entities/spawning/waveCard'
import { FairBoard } from '@/ui/Fair'

const LEAVE_SECONDS = 0.2

interface Notice {
  text: string
  /** Counts up, so a label shown again gets its own card and its own full time. */
  id: number
}

/** The latest notice of one size, gone `WAVE_CARD_SECONDS` after it came, its exit included. */
function useNotice(size: WaveCardSize) {
  const [notice, setNotice] = useState<Notice | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), (WAVE_CARD_SECONDS[size] - LEAVE_SECONDS) * 1000)
    return () => clearTimeout(timer)
  }, [notice, size])
  return [notice, setNotice] as const
}

/**
 * A wave's name: the show card for a new enemy, a set piece or the boss, a small line for a repeat (`waveCardSize`), each in
 * its own place so a line never takes a card down. It comes with the tell (`wave:incoming`, 1 s before the wave, with a
 * vermilion frame's flash); the arrival (`wave:announce`) shows it only when no tell did.
 */
export default function WaveAnnouncement() {
  const [card, setCard] = useNotice('card')
  const [line, setLine] = useNotice('line')
  const [tells, setTells] = useState(0)

  useEffect(() => {
    let id = 0
    const show = (label: unknown, size: unknown) => {
      if (typeof label !== 'string' || !label) return
      const set = size === 'line' ? setLine : setCard
      set({ text: label, id: ++id })
    }
    const incoming = (label: unknown, size: unknown) => {
      setTells((n) => n + 1)
      show(label, size)
    }
    const announce = (label: unknown, size: unknown, told: unknown) => {
      if (!told) show(label, size)
    }
    eventBus.on('wave:announce', announce)
    eventBus.on('wave:incoming', incoming)
    return () => {
      eventBus.off('wave:announce', announce)
      eventBus.off('wave:incoming', incoming)
    }
  }, [setCard, setLine])

  return (
    <>
      {/* Keyed per tell so each one restarts the CSS flash. */}
      {tells > 0 && <div key={tells} className="wave-tell" aria-hidden />}
      <div className="wave-announcement">
        <AnimatePresence>
          {card && (
            <Animated key={card.id} className="wave-banner" exit={{ opacity: 0 }} leave={{ duration: LEAVE_SECONDS }}>
              <FairBoard className="wave-card" shadowClassName="wave-card-shadow fair-hook">
                <span className="wave-banner-text fair-title">{card.text}</span>
              </FairBoard>
            </Animated>
          )}
        </AnimatePresence>
      </div>
      <div className="wave-announcement wave-announcement--line">
        <AnimatePresence>
          {line && (
            <Animated key={line.id} className="wave-line fair-over-ride" exit={{ opacity: 0 }} leave={{ duration: LEAVE_SECONDS }}>
              {line.text}
            </Animated>
          )}
        </AnimatePresence>
      </div>
    </>
  )
}
