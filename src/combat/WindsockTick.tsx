import { useEffect, useRef } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { levelGusts, windNow } from './crosswind.hot'
import { mirrorX } from './mirror'

/**
 * The crosswind's windsock tick (#1398): a painted tin sock hung from the crosshair ring's top, swung downwind and
 * filled with the gust, hidden between gusts. It ships in the level core (`LevelScene`'s export, which Crosshair mounts
 * lazily), so the title's startup JS carries none of the wind; it draws nothing on a still level.
 */
export default function WindsockTick() {
  // Re-armed on every level: the Crosshair stays mounted from the title into a run.
  const level = useGameStore((s) => s.currentLevel)
  const sockRef = useRef<SVGGElement>(null)
  const gusty = levelGusts() !== undefined
  useEffect(() => {
    if (!gusty) return
    let frame = 0
    let last = 0
    const tick = () => {
      const wind = mirrorX() * windNow()
      const el = sockRef.current
      // Write only when the wind moves: nothing at all between gusts.
      if (el && wind !== last) {
        last = wind
        el.style.opacity = wind === 0 ? '0' : String(0.4 + 0.6 * Math.abs(wind))
        // Hanging (0°) to straight out (90°) as the gust fills; SVG turns clockwise, so a wind to the right turns it back.
        el.setAttribute('transform', `rotate(${-Math.sign(wind) * (20 + 70 * Math.abs(wind))})`)
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [level, gusty])

  if (!gusty) return null
  return (
    <g transform="translate(24 3)">
      <g ref={sockRef} className="crosshair-windsock" style={{ opacity: 0 }}>
        <path d="M-2.5 0 L2.5 0 L1.6 14 L-1.6 14 Z" fill="#f2ead8" stroke="#2b1d14" strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M-2.2 4 L2.2 4 L1.9 9 L-1.9 9 Z" fill="#d23b2a" />
      </g>
      <circle r="1.6" fill="#2b1d14" />
    </g>
  )
}
