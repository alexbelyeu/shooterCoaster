import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { gameTime } from '@/core/gameClock'
import { WEAPONS, pickupRemaining, type PickupWeaponId } from '@/combat/weapons/weaponTypes'

const RING_R = 22
const RING_C = 2 * Math.PI * RING_R

/** The pickup gun (#185) beside the combo meter; its ring drains on the game clock, so a pause holds it, and stays full for a daily's house gun (#2417). */
export default function WeaponBadge() {
  const weapon = useGameStore((s) => s.weapon)
  const [shown, setShown] = useState<PickupWeaponId | null>(null)
  const [live, setLive] = useState(false)
  const fillRef = useRef<SVGCircleElement>(null)

  useEffect(() => {
    if (weapon.id === null) {
      setLive(false)
      return
    }
    setShown(weapon.id)
    setLive(true)
    let raf = 0
    const draw = () => {
      const left = pickupRemaining(weapon, gameTime())
      fillRef.current?.style.setProperty('stroke-dashoffset', String(RING_C * (1 - left)))
      if (left <= 0) {
        setLive(false)
        return
      }
      if (weapon.until === Infinity) return
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [weapon])

  const style = { '--weapon-color': shown ? WEAPONS[shown].uiColor : undefined } as CSSProperties

  return (
    <div className={`hud-weapon${live ? ' is-visible' : ''}`} style={style} aria-hidden={!live}>
      <div className="hud-weapon-ring">
        <svg viewBox="0 0 52 52" width="52" height="52">
          <circle className="hud-weapon-ring-edge" cx="26" cy="26" r={RING_R} />
          <circle className="hud-weapon-ring-bg" cx="26" cy="26" r={RING_R} />
          <circle ref={fillRef} className="hud-weapon-ring-fill" cx="26" cy="26" r={RING_R} strokeDasharray={RING_C} />
        </svg>
        {shown && (
          <svg className="hud-weapon-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d={WEAPONS[shown].icon} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      {shown && <span className="hud-weapon-label">{WEAPONS[shown].label}</span>}
    </div>
  )
}
