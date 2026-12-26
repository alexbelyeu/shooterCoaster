import { useEffect, useRef, type ReactNode } from 'react'
import { eventBus } from '@/core/EventBus'
import { shooter, type Player } from './hitFeedback'
import { flashHitmarker } from './reticleDom'

/**
 * A crosshair's own marks, 48 px square: outer ring + 4 tick marks + glowing centre dot, `children` under the dot.
 * While the trigger is held the ticks contract inward and the dot flashes.
 * Hitmarker: a 4-tick "X" that flashes white on `player`'s 'enemy:hit' and gold on their
 * 'enemy:killed' (CSS classes toggled directly on the DOM node).
 */
export default function ReticleMarks({ firing, player, children }: { firing: boolean; player: Player; children?: ReactNode }) {
  const hitRef = useRef<SVGGElement>(null)

  useEffect(() => {
    const theirs = () => (shooter.now ?? 0) === player
    const onHit = () => theirs() && flashHitmarker(hitRef.current, 'is-hit')
    const onKill = () => theirs() && flashHitmarker(hitRef.current, 'is-kill')
    eventBus.on('enemy:hit', onHit)
    eventBus.on('enemy:killed', onKill)
    return () => {
      eventBus.off('enemy:hit', onHit)
      eventBus.off('enemy:killed', onKill)
    }
  }, [player])

  const tickOut = firing ? 9 : 13
  const tickIn = firing ? 5 : 7
  const dotR = firing ? 2.8 : 2
  const ringR = firing ? 15 : 18

  return (
    <>
      {/* Outer ring */}
      <circle
        cx="24" cy="24" r={ringR}
        fill="none"
        stroke="rgba(255, 255, 255, 0.5)"
        strokeWidth="1.2"
        style={{ transition: 'r 0.06s ease-out' }}
      />

      {/* 4 tick marks */}
      <line x1="24" y1={24 - tickOut} x2="24" y2={24 - tickIn}
        stroke="white" strokeWidth="2" strokeLinecap="round"
        style={{ transition: 'y1 0.06s ease-out, y2 0.06s ease-out' }} />
      <line x1="24" y1={24 + tickIn} x2="24" y2={24 + tickOut}
        stroke="white" strokeWidth="2" strokeLinecap="round"
        style={{ transition: 'y1 0.06s ease-out, y2 0.06s ease-out' }} />
      <line x1={24 - tickOut} y1="24" x2={24 - tickIn} y2="24"
        stroke="white" strokeWidth="2" strokeLinecap="round"
        style={{ transition: 'x1 0.06s ease-out, x2 0.06s ease-out' }} />
      <line x1={24 + tickIn} y1="24" x2={24 + tickOut} y2="24"
        stroke="white" strokeWidth="2" strokeLinecap="round"
        style={{ transition: 'x1 0.06s ease-out, x2 0.06s ease-out' }} />

      {/* Glow halo */}
      <circle
        cx="24" cy="24"
        r={firing ? 5 : 3.5}
        fill="none"
        stroke={firing ? 'rgba(255, 80, 80, 0.7)' : 'rgba(255, 100, 100, 0.3)'}
        strokeWidth={firing ? 2 : 1}
        style={{ transition: 'all 0.06s ease-out' }}
      />

      {/* Hitmarker "X" — hidden until a hit/kill class is applied */}
      <g ref={hitRef} className="hitmarker" strokeWidth="2.6" strokeLinecap="round">
        <line x1="16" y1="16" x2="20" y2="20" />
        <line x1="32" y1="16" x2="28" y2="20" />
        <line x1="16" y1="32" x2="20" y2="28" />
        <line x1="32" y1="32" x2="28" y2="28" />
      </g>

      {children}

      {/* Centre dot */}
      <circle
        cx="24" cy="24" r={dotR}
        fill={firing ? '#ff4444' : '#ff6666'}
        style={{ transition: 'r 0.06s ease-out, fill 0.06s ease-out' }}
      />
    </>
  )
}
