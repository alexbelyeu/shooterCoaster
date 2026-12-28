import { useEffect, useState } from 'react'
import { AnimatePresence } from '@/ui/Presence'
import Animated from '@/ui/Animated'
import { eventBus } from '@/core/EventBus'
import { WAVE_CARD_SECONDS, type WaveCardSize } from '@/entities/spawning/waveCard'
import { FairBoard } from '@/ui/Fair'
import { useCallRefused } from './callStage'

const LEAVE_SECONDS = 0.2

interface Notice {
  text: string
  /** Not the text: a label shown again gets its own full time. */
  id: number
}

function useNotice(size: WaveCardSize) {
  const [notice, setNotice] = useState<Notice | null>(null)
  const refused = useCallRefused(size === 'card' ? 'waveCard' : 'waveLine', notice !== null)
  useEffect(() => {
    if (!notice) return
    // Dropped, not held: room made late would show it for a blink.
    const timer = setTimeout(() => setNotice(null), refused ? 0 : (WAVE_CARD_SECONDS[size] - LEAVE_SECONDS) * 1000)
    return () => clearTimeout(timer)
  }, [notice, size, refused])
  return [notice, setNotice, refused] as const
}

/** A wave's name, as the show card or the small line (`waveCardSize`), each in its own place so a line never takes a card down. */
export default function WaveAnnouncement() {
  const [card, setCard, cardRefused] = useNotice('card')
  const [line, setLine, lineRefused] = useNotice('line')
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
        {!cardRefused && (
          <AnimatePresence>
            {card && (
              <Animated key={card.id} className="wave-banner" exit={{ opacity: 0 }} leave={{ duration: LEAVE_SECONDS }}>
                <FairBoard className="wave-card" shadowClassName="wave-card-shadow fair-hook">
                  <span className="wave-banner-text fair-title">{card.text}</span>
                </FairBoard>
              </Animated>
            )}
          </AnimatePresence>
        )}
      </div>
      <div className="wave-announcement wave-announcement--line">
        {!lineRefused && (
          <AnimatePresence>
            {line && (
              <Animated key={line.id} className="wave-line fair-over-ride" exit={{ opacity: 0 }} leave={{ duration: LEAVE_SECONDS }}>
                {line.text}
              </Animated>
            )}
          </AnimatePresence>
        )}
      </div>
    </>
  )
}
