import { useCallback, useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import type { LevelConfig } from '@/types/level'
import { e2eBoss, isE2E, levelTimeHeld, type E2EBossStage } from '@/testing/e2eState'
import { BOSS_SPECS } from './bossSpecs'
import { BOSS_CALL, calledArrival, stageDue } from './bossModel'
import { rideProgress } from '@/track/rideProgress.hot'
import { useWorld } from '@/levels/environments/worlds'
import type { ArcTable } from '@/track/arcLength'
import type { TowMechanic } from '@/track/mechanics'
import type { HeightFunction } from '@/utils/terrainNoise'
import { RUN_SECONDS } from '@/levels/pacing'
import { holdComboForBoss, releaseComboHold } from '@/combat/comboRuntime.hot'

type Stage = Exclude<E2EBossStage, 'none' | 'defeated'>

interface BossSpawnerProps {
  boss: NonNullable<LevelConfig['boss']>
  track: ArcTable
  groundFn: HeightFunction
  /** The track parameters its tell and arrival come at, for a boss that `arriveOnRide`. */
  rideAt?: { tell: number; arrive: number }
  tow?: TowMechanic
}

/**
 * Tell and arrival run on GameTimer's `timeRemaining`, which holds through pauses and the countdown, or on the ride's
 * progress for a boss that `arriveOnRide` (`stageDue`); a set piece's `BOSS_CALL` brings both forward (`calledArrival`). The boss's
 * component comes from the level's world chunk (#862).
 */
export default function BossSpawner({ boss, track, groundFn, rideAt, tow }: BossSpawnerProps) {
  const Boss = useWorld().bosses[boss.type]
  const spec = BOSS_SPECS[boss.type]
  const [stage, setStage] = useState<Stage>('waiting')
  const stageRef = useRef<Stage>('waiting')
  // EnemySpawner remounts this per run, a frame or more after the run starts: only this run's summon is ours.
  const [runId] = useState(() => useGameStore.getState().runId)
  const summonedRef = useRef(false)
  // The level second a set piece called the boss in (`BOSS_CALL`), while it still waited.
  const calledRef = useRef<number | null>(null)

  useEffect(() => {
    const onCall = () => {
      if (stageRef.current === 'waiting') calledRef.current ??= RUN_SECONDS - useGameStore.getState().timeRemaining
    }
    eventBus.on(BOSS_CALL.event, onCall)
    return () => eventBus.off(BOSS_CALL.event, onCall)
  }, [])

  // A run that ends (or a boss that unmounts) before its first weak point opens leaves no held chain behind.
  useEffect(() => releaseComboHold, [])

  const advance = useCallback((next: Stage) => {
    stageRef.current = next
    setStage(next)
    if (isE2E) {
      e2eBoss.stage = next
      if (next === 'incoming') e2eBoss.told = false
    }
  }, [])

  useEffect(() => {
    if (!isE2E) return
    e2eBoss.stage = 'waiting'
    e2eBoss.tellEvent = spec.tell.event ?? null
    return () => {
      e2eBoss.stage = 'none'
      e2eBoss.tellEvent = null
    }
  }, [spec])

  useFrame(() => {
    const s = useGameStore.getState()
    if (s.phase !== 'playing') return
    const summoned = isE2E && e2eBoss.summon === runId
    if (summoned) {
      e2eBoss.summon = null
      summonedRef.current = true
    }
    // Read live: the first playing frame already has this run's reset timer (GameTimer's layout effect).
    const elapsed = RUN_SECONDS - s.timeRemaining
    const at = calledArrival(boss.at, spec.tell.seconds, calledRef.current)
    const t = rideProgress()
    // While a test holds the level timer the ride still moves on the frame time, as far as its checks take on that
    // runner (#1158): a ride-keyed boss then waits on its seconds, which the hold stops, like every other boss. A called
    // boss comes on the level's seconds.
    const rideKey = levelTimeHeld() || calledRef.current !== null ? undefined : rideAt
    if (stageRef.current === 'waiting' && (summoned || stageDue(elapsed, at - spec.tell.seconds, t, rideKey?.tell))) {
      advance('incoming')
      holdComboForBoss()
      eventBus.emit('wave:incoming', spec.tell.label)
      if (spec.tell.event !== undefined) eventBus.emit(spec.tell.event, spec.tell.eventArg)
      return
    }
    // A summoned boss arrives once its tell has run a frame, so the smoke's boss step covers the tell too.
    const arrives = summonedRef.current ? e2eBoss.told : stageDue(elapsed, at, t, rideKey?.arrive)
    if (stageRef.current === 'incoming' && arrives) advance('active')
  })

  const onDone = useCallback(() => {
    if (stageRef.current !== 'done') advance('done')
  }, [advance])

  if (stage === 'done' || !Boss) return null
  return <Boss
      id={boss.type}
      active={stage === 'active'}
      incoming={stage === 'incoming'}
      onDone={onDone}
      track={track}
      groundFn={groundFn}
      tow={tow}
    />
}
