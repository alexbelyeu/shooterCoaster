import { useEffect, useState, type CSSProperties, type PointerEvent } from 'react'
import { sfx } from '@/audio/sfx'
import { FairStar } from '@/ui/Fair'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { uiScale } from '@/ui/uiScale'
import { LAP_MS, lapStart, ROW, TARGET_PX, targetAt } from './shootingRow'

/** Long enough to see the last target down before a still row stands up again. */
const ROW_DOWN_MS = 700

function Duck() {
  return (
    <svg viewBox="0 0 24 24">
      <path className="loading-duck" d="M2 11q3 2 6 1.4 3-.4 3.4-3A5 5 0 1 1 19 11.6Q21 21 12 21 3 21 2 11Z" />
      <path className="loading-duck-bill" d="M19.6 6.2 23.2 8l-3.6 1.6Z" />
      <path className="loading-duck-wing" d="M7 15q4 3 8-.6" />
      <circle cx="16.4" cy="6.6" r="1.1" />
    </svg>
  )
}

/**
 * Painted targets crossing the loading board on a rail (#2733): a shot tips one over, and it comes round again standing.
 * Under reduced motion nothing comes round, so the row stands up again once all are down (#2749).
 * CSS carries them (`.loading-target`), so they glide on while a shader build holds the main thread. Nothing is counted.
 */
export default function ShootingGallery() {
  const [down, setDown] = useState<readonly number[]>([])

  useEffect(() => {
    if (down.length < ROW.length || !prefersReducedMotion()) return
    const timer = setTimeout(() => setDown([]), ROW_DOWN_MS)
    return () => clearTimeout(timer)
  }, [down])

  const shoot = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return
    const rail = e.currentTarget
    // Where the row was at the press, not now: a press can wait seconds for the main thread while the row glides on.
    // Reduced motion runs no animation: the row stands at its start.
    const lap = rail.querySelector('.loading-target')?.getAnimations()[0]
    const laps = lap && typeof lap.startTime === 'number' ? Math.max(0, e.timeStamp - lap.startTime) / LAP_MS : 0
    const { left, width } = rail.getBoundingClientRect()
    const u = uiScale()
    const i = targetAt((e.clientX - left) / u, laps, width / u)
    if (i < 0 || down.includes(i)) return
    setDown([...down, i])
    // Silent until audio is unlocked and the menus' sounds are baked.
    sfx().ui('select')
  }

  return (
    <div
      className="loading-row"
      aria-hidden="true"
      style={{ '--target': `calc(var(--u)*${TARGET_PX})`, '--lap': `${LAP_MS}ms` } as CSSProperties}
      onPointerDown={shoot}
    >
      {ROW.map((kind, i) => (
        <div
          key={i}
          className={`loading-target${down.includes(i) ? ' is-down' : ''}`}
          style={{ '--from': lapStart(i) } as CSSProperties}
          onAnimationIteration={() => setDown((d) => d.filter((t) => t !== i))}
        >
          <span>{kind === 'duck' ? <Duck /> : <FairStar earned />}</span>
        </div>
      ))}
    </div>
  )
}
