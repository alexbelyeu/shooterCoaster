import { useEffect, useMemo, useRef, useState } from 'react'
import { scoreMarks } from '@/combat/ghostTrack.hot'
import { loadPace, raceLine } from '@/combat/scorePace'
import { bestOn, rushKey, rushStages, rushTimeLine } from '@/levels/bossRush'
import { getAllLevels } from '@/levels/LevelRegistry'
import { countsForCampaign, dareScore, runBest, rushSeconds, useGameStore } from '@/store/useGameStore'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { fmt } from '@/ui/fmt'

/** Exponential approach rate (1/s): ~0.8 s to settle on a 500-point jump. */
const TWEEN_RATE = 8
/** A point scored knocks the numbers down a notch, like a ticket counter's wheel clicking over. */
const TICK_KEYFRAMES: Keyframe[] = [{ transform: 'translateY(-0.12em)' }, { transform: 'none' }]
const TICK_TIMING: KeyframeAnimationOptions = { duration: 120, easing: 'ease-out' }

/**
 * The line under the score: how the run stands against the level's best one, second by second (#2944), or just that best
 * on a run that isn't raced (a daily, a house rule) and where no timeline of it is kept.
 */
function BestLine({ best }: { best: number }) {
  const levelId = useGameStore((s) => (countsForCampaign(s.runMode) ? s.currentLevel : null))
  const pace = useMemo(() => levelId && loadPace(levelId, best), [levelId, best])
  // A render a second: the store's time left moves in whole ones.
  useGameStore((s) => s.timeRemaining)
  const race = pace ? raceLine(scoreMarks.at, scoreMarks.count - 1, pace) : null
  const lead = race?.lead ?? false
  // A pause unmounts the HUD: a moment already up when the line mounts has had its drop-in (#2958).
  const [resumed, setResumed] = useState(lead)
  if (resumed && !lead) setResumed(false)
  return <div className={`hud-best${lead ? ' hud-best--front' : ''}${lead && !resumed ? ' fair-hook' : ''}`}>{race?.text ?? `Best ${fmt(Math.round(best))}`}</div>
}

/** The line under the score in a Boss Rush, which races its best time and no score (#3021). */
function RushLine() {
  const stages = useMemo(() => rushKey(rushStages(getAllLevels())), [])
  const best = useGameStore((s) => bestOn(s.bossRushBest, stages))
  const seconds = useGameStore(rushSeconds)
  return <div className="hud-best">{rushTimeLine(seconds, best)}</div>
}

/**
 * Score numerals that tween toward the store value. Never re-renders for score
 * changes: it subscribes to the store outside React and runs one rAF loop only
 * while the displayed value is catching up.
 */
export default function ScoreDisplay() {
  const valueRef = useRef<HTMLSpanElement>(null)
  const best = useGameStore((s) => runBest(s)?.score ?? 0)
  const rush = useGameStore((s) => s.runMode.mode === 'bossRush')
  const beat = useGameStore((s) => dareScore(s.runMode) ?? 0)

  useEffect(() => {
    const el = valueRef.current
    if (!el) return
    let shown = useGameStore.getState().score
    let target = shown
    let raf = 0
    let last = 0
    let tick: Animation | null = null
    el.textContent = fmt(Math.round(shown))

    const step = (now: number) => {
      const dt = last ? Math.min(0.25, (now - last) / 1000) : 1 / 60
      last = now
      shown += (target - shown) * (1 - Math.exp(-dt * TWEEN_RATE))
      if (Math.abs(target - shown) < 0.5) shown = target
      el.textContent = fmt(Math.round(shown))
      if (shown !== target) {
        raf = requestAnimationFrame(step)
      } else {
        raf = 0
        last = 0
      }
    }

    const unsub = useGameStore.subscribe((s, prev) => {
      if (s.score === prev.score) return
      if (s.score < shown) shown = s.score // reset (new run): no counting down
      target = s.score
      if (s.score > prev.score && !prefersReducedMotion()) {
        tick?.cancel()
        tick = el.animate(TICK_KEYFRAMES, TICK_TIMING)
      }
      if (!raf) raf = requestAnimationFrame(step)
    })

    return () => {
      unsub()
      if (raf) cancelAnimationFrame(raf)
      tick?.cancel()
    }
  }, [])

  return (
    <div className="hud-score">
      <span ref={valueRef} className="hud-score-value hud-number">
        0
      </span>
      {rush ? (
        <RushLine />
      ) : beat > 0 ? (
        <div className="hud-best">
          {fmt(beat)} to beat
        </div>
      ) : (
        best > 0 && <BestLine best={best} />
      )}
    </div>
  )
}
