import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3, type Vector3 as ThreeVector3 } from 'three'
import { useGameStore } from '@/store/useGameStore'
import type { GamePhase } from '@/types/game'
import { placeSound, prepareSfx, setSfxListener, sfx } from '@/audio/sfx'
import { dropSound } from '@/audio/soundGuard'
import { isAudioReady, setMusicDucked, setPauseMix, whenAudioReady } from '@/audio/AudioEngine'
import { scrimPlayer, withScrim } from '@/audio/musicEngine'
import { eventBus } from '@/core/EventBus'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { rushComplete, rushStages } from '@/levels/bossRush'
import { isInRun, isLevelActive } from '@/store/startPhase'
import { reportLoad } from '@/core/loadProgress'
import { loadWorld } from '@/levels/environments/worlds'
import { SHOWSTOPPER_FIRED_EVENT } from '@/combat/showstopper'
import { FIREWORK_BURST_EVENT, FIREWORK_LAUNCH_EVENT } from '@/effects/fireworkEvents'
import { applyCombatMix, type CombatMixTargets } from '@/audio/combatMix'
import { scoreSlot } from '@/audio/scores/scoreSlot'
import { RESULTS_CUTS, resultsCut, type ResultsCut } from '@/audio/scores/resultsCut'
import { runStars } from '@/levels/scoring'
import { BONUS_SCORED_EVENT, type BonusScoredEvent, type EnemyKilledEvent } from '@/combat/hitFeedback'
import type { BossDefeatedEvent, BossHitEvent, BossSpawnEvent } from '@/entities/bosses/BossBase'
import { FROST_SMEAR_EVENT, SNOWBALL_SPLAT_EVENT } from '@/ui/hud/SnowSplat'
import { COMBO_MILESTONE_EVENT, milestoneRank } from '@/combat/comboMilestones'
import { BYSTANDER_HIT_EVENT, type BystanderHitEvent } from '@/combat/bystanders'
import { BELAY_SAVED_EVENT } from '@/combat/belayEvent'
import { BLIMP_CRASH_EVENT, BLIMP_GRAPPLE_EVENT, BLIMP_HATCH_EVENT, BLIMP_RELEASE_EVENT, BLIMP_SET_DOWN_EVENT } from '@/track/towCatch.hot'

/**
 * The results score's cut for the run that just ended: a campaign or daily run's from its stars, as the results screen
 * shows them (#792, #797); a Boss Rush's from whether it beat every boss, since a stage's score is only its boss (#1011); a
 * Grand Tour's from whether the last world's boss fell (#1299).
 */
function finishedRunCut(level: string): ResultsCut {
  const s = useGameStore.getState()
  if (s.runMode.mode === 'bossRush') {
    return rushComplete(s.runMode.stage, s.bossSeconds !== null, rushStages(getAllLevels()).length) ? 'results-win' : 'results-lose'
  }
  if (s.runMode.mode === 'grandTour') return s.bossSeconds !== null ? 'results-win' : 'results-lose'
  const config = getLevelConfig(level)
  return resultsCut(config ? runStars(s.score, config) : 0)
}

/**
 * `score`, the level's by day or night (`scoreSlot`), while it runs (held while paused, through the resume Ready / GO), the results score after it: its
 * win cut for 2 or 3 stars, its lose cut for 0 or 1. Leaving for the title or level select: the unmount fades the
 * score, none is built to be faded (#236).
 */
function followPhase(phase: GamePhase, level: string, score: string): Promise<void> {
  if (!isInRun(phase) && phase !== 'results') return Promise.resolve()
  return withScrim((p) => {
    if (phase === 'results') p.playScore(finishedRunCut(level))
    else if (phase === 'paused') p.pauseScore(true)
    else {
      p.playScore(score)
      p.pauseScore(false)
    }
  })
}

const onHit = (e: unknown) => sfx().hit(useGameStore.getState().combo.count, placeSound((e as { position?: ThreeVector3 }).position))
const onKilled = (e: unknown) => {
  const { position, combo, sound = 'pop', bossPart } = e as EnemyKilledEvent
  if (bossPart) sfx().bossPart(combo, bossPart, placeSound(position))
  else sfx().kill(combo, sound, placeSound(position))
}
const onWaveIncoming = () => sfx().waveIncoming()
/** A new Barker's Call (#1367, `GameTimer`): the showman's hand bell. */
const onBarkerCall = () => sfx().barkerCall()
/** A long chain's milestone (#2262): the world's star chimes, 25 the first, 50 the second, 75 and up the third. */
const onMilestone = (milestone: unknown) => sfx().starChime(milestoneRank(milestone as number) - 1)
const onComboBreak = () => sfx().comboBreak()
const _at = new Vector3()
const onBystanderHit = (e: unknown) => {
  const { x, y, z } = (e as BystanderHitEvent).position
  sfx().penalty(placeSound(_at.set(x, y, z)))
}
const onBonus = (e: unknown) => {
  const { position: { x, y, z }, sound } = e as BonusScoredEvent
  if (sound) sfx().kill(useGameStore.getState().combo.count, sound, placeSound(_at.set(x, y, z)))
}
const onClimberSaved = () => sfx().pickup()
const onFrenzy = () => sfx().frenzy()
const onBossHit = (e: unknown) => {
  const { hpFraction, position } = e as BossHitEvent
  sfx().bossHit(hpFraction, placeSound(position))
}
const onFireworkLaunch = (e: unknown) => {
  const { flightS = 0, timeScale = 1 } = (e as { flightS?: number; timeScale?: number } | undefined) ?? {}
  sfx().fireworkWhistle(flightS, timeScale)
}
const onFireworkBurst = () => sfx().fireworkPop()
/** An unshot snowball thumps past: the snow crunch, unplaced (it is at the camera; the event carries only its side). */
const onSnowSplat = () => sfx().kill(0, 'crunch', null)

/** The car hangs on a blimp's cable (#1891): from the hook's catch to the set-down; a new run or level starts off it. */
let onCable = false
const onGrapple = () => {
  onCable = true
  sfx().tow('grapple', null)
}
const onSetDown = () => {
  onCable = false
  sfx().tow('setDown', null)
}
const onRelease = () => sfx().tow('release', null)
const onHatch = (e: unknown) => sfx().tow(e === 'shut' ? 'hatchShut' : 'hatchOpen', null)
const onBlimpCrash = (e: unknown) => {
  onCable = false
  sfx().tow('crash', placeSound(e as ThreeVector3 | undefined))
}

const COMBAT_MIX: CombatMixTargets = {
  duck: (on) => setMusicDucked(on),
  frenzyLift: (on) => sfx().frenzyLift(on),
  intensity: (n) => scrimPlayer()?.setIntensity(n),
}

const SFX_EVENTS: [string, (e: unknown) => void][] = [
  ['enemy:hit', onHit],
  ['enemy:killed', onKilled],
  [BONUS_SCORED_EVENT, onBonus],
  ['wave:incoming', onWaveIncoming],
  ['barker:call', onBarkerCall],
  ['combo:broken', onComboBreak],
  [COMBO_MILESTONE_EVENT, onMilestone],
  [BYSTANDER_HIT_EVENT, onBystanderHit],
  [BELAY_SAVED_EVENT, onClimberSaved],
  ['combo:frenzy', onFrenzy],
  ['boss:hit', onBossHit],
  [SNOWBALL_SPLAT_EVENT, onSnowSplat],
  [FROST_SMEAR_EVENT, onSnowSplat],
  [FIREWORK_LAUNCH_EVENT, onFireworkLaunch],
  [FIREWORK_BURST_EVENT, onFireworkBurst],
  [SHOWSTOPPER_FIRED_EVENT, () => sfx().showstopper()],
  [BLIMP_GRAPPLE_EVENT, onGrapple],
  [BLIMP_HATCH_EVENT, onHatch],
  [BLIMP_SET_DOWN_EVENT, onSetDown],
  [BLIMP_RELEASE_EVENT, onRelease],
  [BLIMP_CRASH_EVENT, onBlimpCrash],
]

/** Level audio host: the level's score (its boss section from `boss:spawn`, a sting on `boss:defeated`) + SFX for the level's lifetime, bus-driven hit / kill / bystander / climber saved / wave / barker's call / combo / boss / firework / Showstopper / blimp tow sounds (the cable's strain while the car hangs on it), slow-mo and pause duck, music intensity, the world's ambience bed. */
export default function LevelAudio() {
  const currentLevel = useGameStore((s) => s.currentLevel)
  const variant = useGameStore((s) => s.runVariant)
  const camera = useThree((s) => s.camera)

  useEffect(() => {
    setSfxListener(camera)
    return () => setSfxListener(null)
  }, [camera])

  useEffect(() => {
    const biome = (currentLevel ? getLevelConfig(currentLevel)?.biome : undefined) ?? 'themePark'
    const level = currentLevel ?? 'level1'
    const score = scoreSlot(level, variant)
    const unfollow = useGameStore.subscribe((s, prev) => {
      if (s.runId !== prev.runId) onCable = false
      if (!isAudioReady()) return
      if (s.showstopper && !prev.showstopper) sfx().showstopperLoaded()
      // A restart mid-boss takes the score back to its loop (from the pause menu: in place, before it resumes).
      if (s.runId !== prev.runId) withScrim((p) => p.playSection(score, 'main'))
      // Results → the next level, or this one by night: that run's own effect opens its score once its scene mounts (#236).
      if (s.phase !== prev.phase && s.currentLevel === currentLevel && s.runVariant === variant) followPhase(s.phase, level, score)
    })
    // The score's boss section from the boss's arrival, its victory sting on the defeat (then the loop again).
    const playSection = (section: 'boss' | 'sting') => {
      if (isAudioReady()) withScrim((p) => p.playSection(score, section))
    }
    const onBossSpawn = (e: unknown) => {
      sfx().bossArrival(placeSound((e as BossSpawnEvent).position))
      playSection('boss')
    }
    const onBossDefeated = (e: unknown) => {
      sfx().bossDefeat(placeSound((e as BossDefeatedEvent).position))
      playSection('sting')
    }
    const bossEvents: [string, (e: unknown) => void][] = [
      ['boss:spawn', onBossSpawn],
      ['boss:defeated', onBossDefeated],
    ]
    // Audio can unlock after the level mounts (PLAY waits for it only briefly).
    // The loading screen waits for the SFX bake and the score's start (#674).
    let stale = false
    onCable = false
    const cancelStart = whenAudioReady(() => {
      // The ambience comes from this level's own biome, never the mounted `WorldContext` (it lags a cross-biome level change).
      // So may the level's score (`World.scores`, #1682): the music starts once the world is in.
      const world = loadWorld(biome)
      const bank = world
        .then((w) => (stale ? undefined : prepareSfx(level, biome, w.ambience, variant)))
        .catch((e) => dropSound('ambience world', e))
      const music = world.then(() => (stale ? undefined : followPhase(useGameStore.getState().phase, level, score)), () => undefined)
      void Promise.all([music, bank]).then(() => {
        if (!stale) reportLoad(currentLevel, 'audio', 1)
      })
    })
    for (const [event, fn] of [...SFX_EVENTS, ...bossEvents]) eventBus.on(event, fn)
    return () => {
      stale = true
      cancelStart()
      for (const [event, fn] of [...SFX_EVENTS, ...bossEvents]) eventBus.off(event, fn)
      // Still in a run: the next level's track opens once its scene mounts, so fade under it, not before (#168).
      const nextLevel = isInRun(useGameStore.getState().phase)
      unfollow()
      withScrim((p) => (nextLevel ? p.handOverScore(score, ...RESULTS_CUTS) : p.stopScore(score, ...RESULTS_CUTS)))
      sfx().dispose(level, variant)
      setMusicDucked(false, true)
    }
  }, [currentLevel, variant])

  // Not in useFrame: a hidden tab gets no frames but must still go quiet.
  useEffect(() => {
    const sync = (phase: string) => setPauseMix(phase === 'paused')
    sync(useGameStore.getState().phase)
    const unsubscribe = useGameStore.subscribe((s) => sync(s.phase))
    return () => {
      unsubscribe()
      setPauseMix(false, true)
    }
  }, [])

  useFrame(() => {
    const { combo, timeScale, phase } = useGameStore.getState()
    applyCombatMix(COMBAT_MIX, combo.count, timeScale, phase === 'playing')
    // The world's ambience under the run (silent behind the pause gate while paused), gone on results.
    sfx().ambience(isLevelActive(phase) || phase === 'paused')
    // The tow's cable strains only while the run plays: off for the pause, the results and a restart.
    sfx().towStrain(onCable && phase === 'playing')
  })

  return null
}
