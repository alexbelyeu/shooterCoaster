import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { comboTime } from '@/core/gameClock'
import { COMBO_MILESTONE_EVENT, milestoneCall, milestoneRank } from '@/combat/comboMilestones'
import { COMBO_TIERS, comboTierIndex, comboWindowS } from '@/combat/comboTiers'
import { useCallRefused } from './callStage'
import type { ComboBrokenEvent } from '@/combat/comboRuntime.hot'

const RING_R = 26
const RING_C = 2 * Math.PI * RING_R
const LOST_MS = 900
/** How much longer a lost chain stays up for each milestone it had reached. */
const LOST_PER_RANK_MS = 300
const CALL_MS = 1300

/** The prize rosette the chain earns round its ring (#2262): cream pleats at 25, gilt at 50, a second row at 75, ribbon tails at 100. */
function Rosette({ rank }: { rank: number }) {
  return (
    <g className={`hud-combo-rosette${rank === 1 ? ' is-cream' : ''}`}>
      {rank >= 4 && (
        <g className="hud-combo-tails" transform="rotate(90 32 32)">
          <path d="M0 58 16 70-6 79-7 72-16 68Z" />
          <path d="M64 58 48 70 70 79 71 72 80 68Z" />
        </g>
      )}
      {rank >= 3 && (
        <>
          <circle className="hud-combo-pleat-edge is-outer" cx="32" cy="32" r="41" />
          <circle className="hud-combo-pleats is-outer" cx="32" cy="32" r="41" pathLength="56" />
        </>
      )}
      <circle className="hud-combo-pleat-edge" cx="32" cy="32" r="34" />
      <circle className="hud-combo-pleats" cx="32" cy="32" r="34" pathLength="48" />
    </g>
  )
}

/** Centre-bottom combo meter; its ring drains on the combo clock, so pause, slow-mo and a boss's arrival hold it like the window itself. The boss's defeat stamps a live chain as won. A long chain's milestones are called on it and dress it up (#2262). */
export default function ComboMeter() {
  const count = useGameStore((s) => s.combo.count)
  const lastKillTime = useGameStore((s) => s.combo.lastKillTime)
  const runId = useGameStore((s) => s.runId)
  const [lost, setLost] = useState<ComboBrokenEvent | null>(null)
  /** The run whose live chain its boss's defeat won, or null. */
  const [wonRun, setWonRun] = useState<number | null>(null)
  /** The milestone being called, or null. One slot, so two calls never show at once. */
  const [called, setCalled] = useState<number | null>(null)
  const fillRef = useRef<SVGCircleElement>(null)
  const live = count >= 2
  const won = live && wonRun === runId
  const refused = useCallRefused('milestone', live && called !== null)

  useEffect(() => {
    const onBroken = (e: unknown) => setLost({ ...(e as ComboBrokenEvent) })
    const onDefeated = () => {
      const { combo, runId } = useGameStore.getState()
      if (combo.count >= 2) setWonRun(runId)
    }
    const onMilestone = (milestone: unknown) => setCalled(milestone as number)
    eventBus.on('combo:broken', onBroken)
    eventBus.on(COMBO_MILESTONE_EVENT, onMilestone)
    eventBus.on('boss:defeated', onDefeated)
    return () => {
      eventBus.off('combo:broken', onBroken)
      eventBus.off(COMBO_MILESTONE_EVENT, onMilestone)
      eventBus.off('boss:defeated', onDefeated)
    }
  }, [])

  useEffect(() => {
    if (live) setLost(null)
    else {
      setWonRun(null)
      setCalled(null)
    }
  }, [live])

  useEffect(() => {
    if (called === null) return
    // Dropped, not held: room made late would show it for a blink.
    const t = setTimeout(() => setCalled(null), refused ? 0 : CALL_MS)
    return () => clearTimeout(t)
  }, [called, refused])

  useEffect(() => {
    if (!lost) return
    const t = setTimeout(() => setLost(null), LOST_MS + LOST_PER_RANK_MS * milestoneRank(lost.count))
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
  const rank = milestoneRank(shown)
  const style = { '--ring-c': RING_C } as CSSProperties

  return (
    <div
      className={`hud-combo hud-combo--tier${tier}${live || showLost ? ' is-visible' : ''}${rank > 0 ? ' is-dressed' : ''}${lastShown.current.lost ? ' is-lost' : ''}${won ? ' is-won' : ''}`}
      style={style}
      aria-hidden={!live && !showLost}
    >
      <div className="hud-combo-ring">
        <svg viewBox="0 0 64 64" width="64" height="64">
          {rank > 0 && <Rosette key={rank} rank={rank} />}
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
      {live && called !== null && !refused && (
        <span key={called} className="hud-combo-call" role="status">
          {milestoneCall(called)}
        </span>
      )}
    </div>
  )
}
