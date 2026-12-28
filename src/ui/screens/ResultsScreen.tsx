import { useEffect, useMemo, useRef, useState } from 'react'
import { calledRule, countsForCampaign, dareScore, guestRide, houseRule, medalRun, runBest, secondsLeft, targetsHit, useGameStore, type KillCam, type RidePhoto } from '@/store/useGameStore'
import { finishWon } from '@/combat/gunFinish'
import { stampLine } from '@/levels/weekCard'
import { useSettingsStore } from '@/store/useSettingsStore'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { endingDue } from '@/levels/endingDue'
import { turnedRide } from '@/levels/environments/nightPreset'
import { runNextStar } from '@/levels/scoring'
import { sfx } from '@/audio/sfx'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { SHARED_EVENT } from '@/app/analyticsEvents'
import { eventBus } from '@/core/EventBus'
import ShareMenu from '@/ui/ShareMenu'
import type { ShareMethod } from '@/ui/share'
import { scoreCardRun } from '@/ui/scoreCard'
import type { LeaderboardEntry } from '@/types/game'
import { onlineEndpoint, onlineLeaderboard, onlinePlan, runAccuracy, worldRows, type OnlineEntry } from '@/app/onlineLeaderboard'
import { chainLine, dareLine, isNewRecord, runAdvice, runLines, runMoment, runWrites } from './resultsStats'
import { bystanderCount, bystanderNoun, bystanderType } from '@/combat/bystanders'
import { buildLevelCards, totalStars } from './levelSelectModel'
import { initialsKey, type InitialsState } from './initialsEntry'
import ResultsLeaderboard from './ResultsLeaderboard'
import ResultsMarquee from './ResultsMarquee'
import ResultsKillCam from './ResultsKillCam'
import Animated from '@/ui/Animated'
import { FairBoard, FairMedal, FairStars } from '@/ui/Fair'
import { levelMedals, medalsWon } from '@/levels/medals'
import { foundLine } from '@/levels/spotted'
import { nextMedalLine } from '@/levels/nextMedal'
import { isReloadDue, reloadIfDue } from '@/app/staleReload'
import { encodeGhost, saveGhost } from '@/combat/ghost'
import { recording } from '@/combat/ghostTrack.hot'
import { finishedPace, loadPace, raceVerdict, savePace } from '@/combat/scorePace'
import { bindings, matchesKey } from '@/input/bindings'
import { STAGE, STAGE_AT_MS, stageDue } from './resultsReveal'
import { fmt } from '@/ui/fmt'

const NO_BOARD: LeaderboardEntry[] = []

/** The modes a run's stars can open (#2356): the store's kept flag, and the results' line and plate for it. */
const MODES = [
  { mode: 'bossRush', flag: 'bossRushUnlocked', line: 'A star on every ride. The Boss Rush is open.', play: 'Play Boss Rush' },
  { mode: 'grandTour', flag: 'grandTourUnlocked', line: 'Two stars on every ride. The Grand Tour is open.', play: 'Play Grand Tour' },
] as const

/** The finished run, read once on mount so a Replay / Next during the exit fade doesn't repaint it. */
function snapshotRun() {
  const s = useGameStore.getState()
  const best = runBest(s)
  const biome = getLevelConfig(s.currentLevel ?? '')?.biome
  const turned = biome && s.runVariant === 'night' ? turnedRide(biome) : undefined
  const medals = s.currentLevel ? medalsWon(s.currentLevel, medalRun(s)) : []
  return {
    medals,
    /** The spotter's book's new finds (#2656), read before this run's medals are saved. */
    found: foundLine(s.feats, medals, s.savedMedals[s.currentLevel ?? '']),
    /** Read before this run's medals are saved; a dare keeps to its own score to beat. */
    medalLine:
      s.currentLevel && dareScore(s.runMode) === undefined
        ? nextMedalLine(s.currentLevel, medalRun(s), s.savedMedals[s.currentLevel] ?? [], turned)
        : null,
    levelId: s.currentLevel,
    mode: s.runMode,
    variant: s.runVariant,
    turned,
    score: Math.round(s.score),
    kills: s.kills,
    targetsHit: targetsHit(s),
    totalEnemies: s.totalEnemies,
    hits: s.hits,
    shotsFired: s.shotsFired,
    bystandersHit: s.bystandersHit.length,
    bestCombo: s.bestCombo,
    tricks: s.tricks,
    secondsLeft: secondsLeft(s.timeRemaining, s.runMode),
    chainLostAt: s.chainLostAt,
    bossBeaten: s.bossSeconds !== null,
    bossLeft: s.boss && !s.boss.defeated ? s.boss.name : null,
    /** A save's first finished ride (#2969): the star, the score and one thing to try. What it won is saved, and hangs on the level select. */
    first: countsForCampaign(s.runMode) && dareScore(s.runMode) === undefined && Object.keys(s.savedScores).length === 0,
    previousBest: best?.score ?? 0,
    previousStars: best?.stars ?? 0,
    starsInAll: totalStars(buildLevelCards(getAllLevels(), s.savedScores, s.isLevelUnlocked, {})).earned,
    stampCard: s.stampCard,
    seed: s.runSeed,
    date: Date.now(),
  }
}

/** Null on every build but scoaster.com's own. */
function worldBoard() {
  const endpoint = onlineEndpoint(__BUILT_ON_VERCEL__, window.location.search)
  return endpoint ? onlineLeaderboard(endpoint) : null
}

export default function ResultsScreen() {
  const [run] = useState(snapshotRun)
  // The on-ride photo (#701): kept once it arrives, so the print stays through the exit fade while the next run drops it.
  const livePhoto = useGameStore((s) => s.ridePhoto)
  const [photo, setPhoto] = useState<RidePhoto | null>(livePhoto)
  if (livePhoto && livePhoto !== photo) setPhoto(livePhoto)
  // The kill-cam (#1309), kept the same way: only a run that beat its boss has one, a frame or so into the results.
  const liveKillCam = useGameStore((s) => s.killCam)
  const [killCam, setKillCam] = useState<KillCam | null>(liveKillCam)
  if (liveKillCam && liveKillCam !== killCam) setKillCam(liveKillCam)
  const config = run.levelId ? getLevelConfig(run.levelId) : undefined
  const reducedMotion = usePrefersReducedMotion()
  const [stage, setStage] = useState<number>(reducedMotion ? STAGE.done : STAGE.title)
  /** Only when the reveal reaches the score on its own: a skipped or reduced-motion reveal lights the bulbs without it. */
  const [chase, setChase] = useState(false)
  const saved = useRef(false)
  const board = useGameStore((s) => (run.levelId ? s.leaderboards[run.levelId] : undefined)) ?? NO_BOARD
  const [rank, setRank] = useState<number | null>(null)
  const [opened, setOpened] = useState<readonly (typeof MODES)[number][]>([])
  /** This run ends the campaign (#2464): the way on is the ending, which announces the modes itself. */
  const [ending, setEnding] = useState(false)
  const [initials, setInitials] = useState<InitialsState | null>(null)
  const [online] = useState(worldBoard)
  const [world, setWorld] = useState<{ board: LeaderboardEntry[]; rank: number | null } | null>(null)
  /** Once: on OK, or as the screen closes with the entry still open. */
  const submitOnline = useRef<((letters: string) => void) | null>(null)
  const lettersRef = useRef('')
  const left = useRef(false)
  /**
   * When the reveal began (`performance.now()`). Each stage is timed from it, not from the last stage: every stage's
   * render waits for a frame, which at ~1 s a frame would add to each gap and stretch the 3.5 s reveal to ~30 s (#2054).
   */
  const revealStart = useRef<number | null>(null)
  /** The last star that chimed. */
  const chimed = useRef(-1)
  const nextRef = useRef<HTMLButtonElement>(null)
  /** Only once the submission placed the run (#445): never block Share on it. */
  const worldRank = world?.rank ?? null
  const card = useMemo(() => (config ? scoreCardRun({ ...run, levelId: config.id, worldRank }) : null), [config, run, worldRank])

  const stars = card?.stars ?? 0
  const guest = guestRide(run.mode)
  const beat = dareScore(run.mode) ?? 0
  const record = !guest && isNewRecord(run.score, run.previousBest)
  /** Where the run beat the best one before it or fell short (#2944). Read once, before this run's own timeline is saved over it. */
  const [verdict] = useState(() => {
    const pace = run.levelId && !beat && countsForCampaign(run.mode) && loadPace(run.levelId, run.previousBest)
    return pace ? raceVerdict(finishedPace(run.score), pace) : null
  })
  const counting = stage >= STAGE.count
  const done = stage >= STAGE.done

  const daily = run.mode.mode === 'daily'
  const rule = houseRule(run.mode)
  /** A house rule its player called (#2516): the run keeps a best of its own, off the stars, medals and boards. */
  const called = calledRule(run.mode) !== undefined
  const apart = daily || called || guest
  const moment = useMemo(() => (run.first ? null : runMoment({ ...run, stars, apart })), [run, stars, apart])
  /** The week's card (#2625) once this run is saved, `run.stampCard` until then. */
  const stampCard = useGameStore((s) => s.stampCard)
  const stamped = daily ? stampLine(run.stampCard, stampCard) : null
  /** The gun finish this run's new stars (#2560) or its stamp won. */
  const newStars = countsForCampaign(run.mode) ? Math.max(0, stars - run.previousStars) : 0
  const finish = run.first ? null : finishWon({ stars: run.starsInAll, stamps: run.stampCard.best }, { stars: run.starsInAll + newStars, stamps: stampCard.best })
  const fitted = useSettingsStore((s) => s.gunFinish === finish?.id)
  const momentShown = moment !== null && stage >= STAGE.stats
  /** No Next Level after a daily or a guest ride: each is one run, not a step in the campaign. */
  const nextLevel = daily || guest ? null : (config?.nextLevel ?? null)
  // Read live: this run's own save (below) can be what unlocks it.
  const nextOpen = useGameStore((s) => nextLevel !== null && s.isLevelUnlocked(nextLevel))
  const enterTo = ending ? 'ending' : nextLevel === null ? 'levels' : nextOpen ? 'next' : 'replay'

  /** Once only, and the reveal stops: the screen lingers through its exit fade, over the next run's countdown. */
  function leave(to: 'levels' | 'replay' | 'next' | 'ending' | (typeof MODES)[number]['mode']) {
    if (left.current) return
    left.current = true
    // A chunk failed mid-session (#823, #888): the next screen loads fresh, its sign-off sent first.
    if (isReloadDue()) {
      submitOnline.current?.(lettersRef.current)
      if (reloadIfDue()) return
    }
    const store = useGameStore.getState()
    if (to === 'replay') store.restartRun('results')
    else if (to === 'next' && nextLevel) store.startRun(nextLevel, { from: 'results' })
    else if (to === 'bossRush' || to === 'grandTour') store.startMode(to, 'results')
    else if (to === 'ending') store.setEnding('opening')
    else store.setPhase('levelSelect')
  }

  // Saved on mount, after previousBest was read; the board entry goes in under the last initials so leaving early never loses it.
  useEffect(() => {
    if (!config || saved.current) return
    saved.current = true
    const store = useGameStore.getState()
    const entry = {
      level: config.id,
      score: run.score,
      maxScore: config.maxScore,
      stars,
      timestamp: run.date,
      bestCombo: run.bestCombo,
    }
    store.saveRunResult(entry)
    const now = useGameStore.getState()
    const ends = endingDue(getAllLevels(), now.savedScores, { ...run, mode: run.mode.mode }, now.endingSeen)
    setEnding(ends)
    if (!ends) setOpened(MODES.filter((m) => now[m.flag] && !store[m.flag]))
    if (run.medals.length > 0) store.saveMedals(config.id, run.medals)
    const show = (top: OnlineEntry[], rank: number | null) => {
      if (!left.current) setWorld({ board: worldRows(top, config.maxScore, config.starThresholds), rank })
    }
    const submit = (letters: string, daily?: string) =>
      online
        ?.submit({
          level: config.id,
          initials: letters,
          score: run.score,
          seed: run.seed,
          kills: run.kills,
          accuracy: runAccuracy(run.hits, run.shotsFired),
          version: __APP_VERSION__,
          daily,
          // A daily's new best goes up with its ghost, which rides with the day's next players if it tops the board (#1042).
          ghost: daily && recording.count ? encodeGhost(recording) : undefined,
        })
        .then((result) => result && show(result.top, result.rank))

    const writes = runWrites(run.mode, record)
    const daily = run.mode.mode === 'daily' ? run.mode.dateKey : null
    let placed: number | null = null
    if (writes.ghost) {
      saveGhost(config.id, recording)
      savePace(config.id, finishedPace(run.score))
    }
    if (writes.board) {
      placed = store.addLeaderboardEntry(config.id, { score: run.score, stars, date: run.date })
      setRank(placed)
      if (placed !== null && !run.first) setInitials({ letters: store.lastInitials, slot: 0 })
    }
    if (!online || !writes.world) return
    const plan = onlinePlan(config.id, daily, record, placed !== null)
    if (plan.kind === 'show') void online.top(plan.board).then((top) => top && show(top, null))
    else if (plan.kind === 'submitNow') void submit(store.lastInitials, plan.daily)
    else {
      lettersRef.current = store.lastInitials
      submitOnline.current = (letters) => {
        submitOnline.current = null
        void submit(letters)
      }
    }
  }, [config, run, stars, online, record])

  useEffect(() => () => submitOnline.current?.(lettersRef.current), [])

  useEffect(() => {
    if (done) return
    const from = (revealStart.current ??= performance.now())
    const timer = setTimeout(() => {
      if (left.current) return
      const next = stageDue(stage, performance.now() - from)
      if (stage < STAGE.star && next >= STAGE.star) setChase(true)
      setStage(next)
    }, STAGE_AT_MS[stage + 1] - (performance.now() - from))
    return () => clearTimeout(timer)
  }, [stage, done])

  useEffect(() => {
    // A late timer can land past a star: the last one lit still chimes. A skipped reveal has none.
    const i = Math.min(stage - STAGE.star, stars - 1)
    if (left.current || stage >= STAGE.done || i <= chimed.current) return
    chimed.current = i
    sfx().starChime(i)
  }, [stage, stars])

  // With the stats, not the stars, so it never covers a chime; a skipped or reduced-motion reveal plays it too.
  useEffect(() => {
    if (momentShown && !left.current) sfx()[moment.cue](null)
  }, [momentShown, moment])

  function initialsInput(key: string): void {
    if (!initials || !config) return
    const next = initialsKey(initials, key)
    if (next === null) return
    if (next === 'confirm') {
      setInitials(null)
      sfx().ui('launch')
      submitOnline.current?.(initials.letters)
      return
    }
    lettersRef.current = next.letters
    if (next.letters !== initials.letters) useGameStore.getState().setEntryInitials(config.id, run.date, next.letters)
    setInitials(next)
    sfx().ui('select')
  }

  function onShared(method: ShareMethod) {
    if (config) eventBus.emit(SHARED_EVENT, config.id, method, daily)
  }

  // Read through a ref so the listener sees the live entry state without re-subscribing every render.
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {})
  keyHandler.current = (e) => {
    if (!config) return
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const target = e.target instanceof Element ? e.target : null
    // The open share menu's own keys (arrows, Esc) stay its own.
    if (target?.closest('.share-menu')) return
    if (initials) {
      // A pending entry owns every key it takes, even under a focused button and during the reveal:
      // preventDefault stops the button's click and MuteButton's S (R and S are letters).
      if (initialsKey(initials, e.key) === null) return
      e.preventDefault()
      // Enter before the entry opens skips the reveal; a held Enter never confirms it.
      if (e.key === 'Enter' && e.repeat) return
      if (!done) {
        if (e.key === 'Enter') setStage(STAGE.done)
      } else initialsInput(e.key)
      return
    }
    // A focused results button or share link turns Enter into its own click; one outside (the mute toggle) must not swallow it.
    if (e.key === 'Enter' && target?.closest('.results-screen button, .results-screen a')) return
    if (e.repeat) return
    if (e.key === 'Enter') leave(enterTo)
    else if (matchesKey(bindings(), 'replay', e.key)) leave('replay')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current(e)
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [])

  if (!config) return null

  const nextName = nextLevel ? (getLevelConfig(nextLevel)?.name ?? nextLevel) : null
  const next = runNextStar(run.score, config)
  const entryOpen = done && initials !== null
  const starsShown = done ? stars : Math.max(0, Math.min(stars, stage - STAGE.star + 1))
  const bystanders = bystanderType(config.enemies)
  const advice = runAdvice(run, next, run.medalLine)
  const lines = runLines({
    ...run,
    bystanders: bystanders && { noun: bystanderNoun(bystanders), total: bystanderCount(config.enemies), hit: run.bystandersHit },
  }).filter((line) => !run.first || advice.stats.includes(line.stat))
  const plates = [
    { to: 'ending', label: 'See the Ending', shown: ending },
    { to: 'next', label: 'Next Level', shown: nextOpen },
    { to: 'replay', label: 'Replay', shown: true },
    { to: 'levels', label: 'Levels', shown: true },
  ] as const
  const go = plates.find((p) => p.to === enterTo)
  const medals = run.first ? [] : levelMedals(config.id).filter((m) => run.medals.includes(m.id))

  return (
    <div
      className="results-screen fair-stage"
      data-sequence={done ? 'done' : 'running'}
      data-mode={run.mode.mode}
      data-first={run.first || undefined}
      onPointerDown={() => {
        if (!done) setStage(STAGE.done)
      }}
    >
      <div className={`results-card${photo || killCam ? ' has-prints' : ''}`}>
        <FairBoard className="results-panel" shadowClassName="results-panel-shadow fair-arrive" role="region" aria-labelledby="results-title">
          <div className="results-main">
            {daily && <p className="results-badge fair-showcard">Daily Run</p>}
            {run.turned && !daily && <p className="results-badge fair-showcard">{run.turned.name}</p>}
            <h2 id="results-title" className="fair-title">
              {config.name}
            </h2>
            {!run.first && <p className="results-message">{rule ? `House rule: ${rule.line}` : config.message}</p>}

            {beat > 0 && (
              <p className="results-dare" data-shown={stage >= STAGE.stats}>
                {dareLine(run.score, beat)}
              </p>
            )}

            <div className={`results-score${record && !moment && !run.first ? ' has-record' : ''}`}>
              <ResultsMarquee score={run.score} stars={stars} counting={counting} lit={stage >= STAGE.star} chase={chase} done={done} />
              {record && !moment && !run.first && stage >= STAGE.stats && (
                <span className="results-record fair-showcard">{apart ? 'New best' : 'New record'}</span>
              )}
            </div>

            <div className="results-stars">
              <FairStars earned={starsShown} label={`${stars} of 3 stars`} />
            </div>
            {moment && (
              <div className="results-moment" data-moment={moment.kind}>
                {momentShown && (
                  <>
                    {moment.prize && <span className="prize-hook" data-prize={moment.prize} aria-hidden="true" />}
                    <p className="results-moment-card">
                      <strong>{moment.title}</strong>
                      <span>{moment.line}</span>
                    </p>
                  </>
                )}
              </div>
            )}
            <p className="results-next" data-shown={stage >= STAGE.stats}>
              {rule?.oneChain
                ? chainLine(run.chainLostAt)
                : called
                  ? 'Your own rule, your own best. Prizes and boards stay put.'
                  : guest
                    ? 'This ride was on the house. Open the world yourself to keep your stars.'
                    : advice.text}
            </p>
            {medals.length > 0 && (
              <ul className="results-medals" data-shown={stage >= STAGE.stats} aria-label="Medals won this run">
                {medals.map((medal) => (
                  <li key={medal.id} className="results-medal fair-showcard" data-medal={medal.id} title={medal.line}>
                    <FairMedal earned />
                    {medal.name}
                  </li>
                ))}
              </ul>
            )}
            {run.found && !run.first && (
              <p className="results-stamp" data-found data-shown={stage >= STAGE.stats}>
                {run.found}
              </p>
            )}
            {called && (
              <p className="results-best">
                {fmt(Math.max(run.score, Math.round(run.previousBest)))} is your best under this rule on this device
              </p>
            )}
            {!called && !record && run.previousBest > 0 && (
              <p className="results-best">
                {daily ? "Today's best is" : 'Your best is'} {fmt(Math.round(run.previousBest))}
              </p>
            )}
            {verdict && (
              <p className="results-stamp" data-race data-shown={stage >= STAGE.stats}>
                {verdict}
              </p>
            )}
            {stamped && (
              <p className="results-stamp" data-shown={stage >= STAGE.stats}>
                {stamped}
              </p>
            )}
          </div>

          <div className="results-side">
            <ul className="results-stats" data-shown={stage >= STAGE.stats}>
              {lines.map(({ stat, text }) => (
                <li key={stat} className="results-stat" data-stat={stat}>
                  {text}
                </li>
              ))}
            </ul>

            <div className="results-actions" data-shown={done}>
              {finish && (
                <div className="results-opened" data-finish={finish.id}>
                  <p>{fitted ? `${finish.name}, and it rides with you.` : `${finish.price ? 'Five stamps in a week' : `${finish.stars} stars in all`}. The ${finish.name} finish for your gun is won.`}</p>
                  {!fitted && (
                    <button className="fair-plate" onClick={() => useSettingsStore.getState().setGunFinish(finish.id)}>
                      Fit it
                    </button>
                  )}
                </div>
              )}
              {opened.map((m) => (
                <div key={m.mode} className="results-opened" data-opened={m.mode}>
                  <p>{m.line}</p>
                  <button className="fair-plate" aria-label={m.play} onClick={() => leave(m.mode)}>
                    Play
                  </button>
                </div>
              ))}
              {go && (
                <button ref={nextRef} className="fair-plate fair-go" onClick={() => leave(go.to)}>
                  {go.label}
                </button>
              )}
              {plates
                .filter((p) => p.shown && p !== go)
                .map((p) => (
                  <button key={p.to} className="fair-plate" onClick={() => leave(p.to)}>
                    {p.label}
                  </button>
                ))}
              {/* Not in a portal build (#254): its link would send the portal's players off to scoaster.com. */}
              {card && !__PORTAL_BUILD__ && <ShareMenu card={card} onShared={onShared} avoid={[nextRef]} prerender={done} photo={photo?.blob ?? null} />}
            </div>
            <p className="results-keys" data-shown={done}>
              {entryOpen && 'Type your initials or pick them with the arrows. Enter signs it.'}
              {!entryOpen && enterTo === 'next' && 'Enter rides on. R rides again.'}
              {!entryOpen && enterTo === 'ending' && 'Enter closes the fair for the night. R rides again.'}
              {!entryOpen && enterTo === 'levels' && 'Enter takes you to the levels. R rides again.'}
              {!entryOpen && enterTo === 'replay' && `A star unlocks ${nextName}. Enter or R rides again.`}
            </p>
          </div>
        </FairBoard>

        {(photo || killCam) && (
          <div className="results-prints">
            {photo && (
              <figure className="results-print results-photo">
                <img src={photo.url} width={photo.width} height={photo.height} alt={`On-ride photo: ${config.name}`} />
                <figcaption>On-ride photo</figcaption>
              </figure>
            )}
            {killCam && <ResultsKillCam clip={killCam} still={reducedMotion || run.first} card={card} onShared={onShared} />}
          </div>
        )}

        {!called && !guest && !run.first && (!daily || world) && (
          <Animated
            className="results-board-slot"
            from={false}
            to={stage >= STAGE.stats ? { opacity: 1, transform: 'translateX(0px)' } : { opacity: 0, transform: `translateX(${reducedMotion ? 0 : 24}px)` }}
            enter={done ? undefined : { duration: 0.3 }}
          >
            <ResultsLeaderboard
              board={world?.board ?? board}
              rank={world ? world.rank : rank}
              source={daily ? 'today' : world ? 'world' : 'device'}
              editing={entryOpen ? initials : null}
              onKey={initialsInput}
              onSlot={(slot) => initials && setInitials({ ...initials, slot })}
            />
          </Animated>
        )}
      </div>
    </div>
  )
}
