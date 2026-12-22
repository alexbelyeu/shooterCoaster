import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { comboTime } from '@/core/gameClock'
import { COMBO_TIERS, comboTierIndex, comboWindowS } from '@/combat/comboTiers'
import type { ComboBrokenEvent } from '@/combat/comboRuntime.hot'

const RING_R = 26
const RING_C = 2 * Math.PI * RING_R
const LOST_MS = 900

/** Centre-bottom combo meter; its ring drains on the combo clock, so pause, slow-mo and a boss's arrival hold it like the window itself. The boss's defeat stamps a live chain as won. */
export default function ComboMeter() {
  const count = useGameStore((s) => s.combo.count)
  const lastKillTime = useGameStore((s) => s.combo.lastKillTime)
  const runId = useGameStore((s) => s.runId)
  const [lost, setLost] = useState<ComboBrokenEvent | null>(null)
  /** The run whose live chain its boss's defeat won, or null. */
  const [wonRun, setWonRun] = useState<number | null>(null)
  const fillRef = useRef<SVGCircleElement>(null)
  const live = count >= 2
  const won = live && wonRun === runId

  useEffect(() => {
    const onBroken = (e: unknown) => setLost({ ...(e as ComboBrokenEvent) })
    const onDefeated = () => {
      const { combo, runId } = useGameStore.getState()
      if (combo.count >= 2) setWonRun(runId)
    }
    eventBus.on('combo:broken', onBroken)
    eventBus.on('boss:defeated', onDefeated)
    return () => {
      eventBus.off('combo:broken', onBroken)
      eventBus.off('boss:defeated', onDefeated)
    }
  }, [])

  useEffect(() => {
    if (live) setLost(null)
    else setWonRun(null)
  }, [live])

  useEffect(() => {
    if (!lost) return
    const t = setTimeout(() => setLost(null), LOST_MS)
    return () => clearTimeout(t)
  }, [lost])

  useEffect(() => {
    if (!live || won) return
    const windowS = comboWindowS(count)
    let raf = 0
    const draw = () => {
      const left = Math.min(1, Math.max(0, (comboTime() - lastKillTime) / windowS))
      fillRef.current?.style.setProperty('stroke-dashoffset', String(RING_C * left))
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [live, won, count, lastKillTime])

  const showLost = !live && lost !== null
  // While it fades out, keep showing what it last showed, lost colour included (the store's chain is already 0).
  const lastShown = useRef({ count: 0, lost: false, word: 'combo' })
  if (live) lastShown.current = { count, lost: false, word: won ? 'in the bag' : 'combo' }
  else if (showLost) lastShown.current = { count: lost.count, lost: true, word: 'combo lost' }
  const shown = lastShown.current.count
  const tier = comboTierIndex(shown)
  const style = { '--ring-c': RING_C } as CSSProperties

  return (
    <div
      className={`hud-combo hud-combo--tier${tier}${live || showLost ? ' is-visible' : ''}${lastShown.current.lost ? ' is-lost' : ''}${won ? ' is-won' : ''}`}
      style={style}
      aria-hidden={!live && !showLost}
    >
      <div className="hud-combo-ring">
        <svg viewBox="0 0 64 64" width="64" height="64">
          <circle className="hud-combo-ring-edge" cx="32" cy="32" r={RING_R} />
          <circle className="hud-combo-ring-bg" cx="32" cy="32" r={RING_R} />
          {live && (
            <circle
              key={won ? 'won' : 'draining'}
              ref={fillRef}
              className="hud-combo-ring-fill"
              cx="32"
              cy="32"
              r={RING_R}
              strokeDasharray={RING_C}
            />
          )}
        </svg>
        <span key={shown} className="hud-combo-count">
          {shown}
        </span>
      </div>
      <div className="hud-combo-label">
        <span key={tier} className="hud-combo-mult">
          ×{COMBO_TIERS[tier].multiplier}
        </span>
        <span className="hud-combo-word">{lastShown.current.word}</span>
      </div>
    </div>
  )
}
