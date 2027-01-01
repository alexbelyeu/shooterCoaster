/**
 * Pacing (#450): how much of a run, sampled frame by frame by the smoke's `pacing` step, has nothing to shoot on screen.
 * A target counts when the rider can shoot it (#925, `__SC_TEST__.sight()`): in view, readable, and not behind the world.
 * A sample stands for the level time up to the next one; the GO grace and the boss tell are meant to be empty, so they
 * count neither way and end a gap.
 */

const GO_GRACE_SECONDS = 2
/** Boss stages after its defeat. */
const BEATEN = new Set(['defeated', 'done'])
/**
 * The player the pacing run and the ride review play as (#925): hits a game second on the nearest shootable targets
 * (`autoFire(true, rate)`). Unfired, a run kept every enemy alive and its leftovers filled the gym's empty stretches; a player
 * who shoots what they see is who meets them.
 */
export const PLAYER_HITS_PER_SECOND = 3
const LISTED_GAP_SECONDS = 1

const round = (x, places) => Number(x.toFixed(places))

/**
 * Whether sampling ended short of the run's `end`: more than `step` × 2 before it, unless the boss was beaten by then (a
 * boss win with nothing left ends the run early, #961).
 * @param {{ t: number, bossStage?: string }[]} samples
 */
export function samplingCutShort(samples, end, step) {
  const last = samples.at(-1)
  return last.t < end - 2 * step && !BEATEN.has(last.bossStage)
}

/**
 * @param {{ t: number, targets: number, track: number, waveTell?: boolean, bossTell?: boolean }[]} samples in level-time order
 * @param {number} end the run's length in level seconds
 */
export function pacingMetrics(samples, end) {
  let counted = 0
  let empty = 0
  const gaps = []
  let open = null
  const close = () => {
    if (open) gaps.push(open)
    open = null
  }
  samples.forEach((s, i) => {
    const until = Math.min(i + 1 < samples.length ? samples[i + 1].t : end, end)
    // The tell is meant to be empty, and once the boss is beaten the run is its coda: neither counts.
    if (s.bossTell || BEATEN.has(s.bossStage)) return close()
    const from = Math.max(s.t, GO_GRACE_SECONDS)
    if (until <= from) {
      if (s.t < GO_GRACE_SECONDS) close()
      return
    }
    const dt = until - from
    counted += dt
    if (s.targets > 0) return close()
    empty += dt
    open ??= { start: from, track: s.track, seconds: 0 }
    open.seconds += dt
  })
  close()
  const longest = gaps.reduce((a, g) => (a && a.seconds >= g.seconds ? a : g), null)
  const gap = (g) => ({ start: round(g.start, 2), seconds: round(g.seconds, 2), track: round(g.track, 3) })
  return {
    runSeconds: round(end, 2),
    countedSeconds: round(counted, 2),
    noTargetShare: counted > 0 ? round(empty / counted, 3) : 0,
    longestGapSeconds: longest ? round(longest.seconds, 2) : 0,
    longestGap: longest ? gap(longest) : null,
    gaps: gaps.map(gap).filter((g) => g.seconds >= LISTED_GAP_SECONDS),
  }
}

/**
 * The longest stretch with nothing to shoot that touches the boss's tell, null for none (#2416): `pacingMetrics` leaves the
 * tell out and splits a stretch that runs through it, so its gaps never show the seconds as the boss arrives.
 * @param {{ t: number, targets: number, bossTell?: boolean }[]} samples in level-time order
 */
export function arrivalGap(samples) {
  let best = null
  let open = null
  const close = (t) => {
    if (open?.tell && (!best || t - open.start > best.seconds)) best = { start: round(open.start, 2), seconds: round(t - open.start, 2) }
    open = null
  }
  for (const s of samples) {
    if (s.targets > 0) close(s.t)
    else {
      open ??= { start: s.t, tell: false }
      open.tell ||= !!s.bossTell
    }
  }
  if (samples.length) close(samples.at(-1).t)
  return best
}

/** The fight that wave cards must stay out of (#2285): up to the boss, and the most of it that may have a full-size card up. */
export const CARD_WINDOW_SECONDS = 38
export const CARD_SHARE_MAX = 0.35

/**
 * The share of the first `CARD_WINDOW_SECONDS` with a full-size wave card up, and the longest one stayed.
 * @param {{ t: number, card?: string | null }[]} samples in level-time order
 */
export function cardMetrics(samples) {
  let up = 0
  let total = 0
  let longest = 0
  let run = 0
  samples.forEach((s, i) => {
    if (s.t >= CARD_WINDOW_SECONDS || i + 1 === samples.length) return
    const dt = Math.min(samples[i + 1].t, CARD_WINDOW_SECONDS) - s.t
    total += dt
    run = s.card ? (s.card === samples[i - 1]?.card ? run : 0) + dt : 0
    if (s.card) up += dt
    longest = Math.max(longest, run)
  })
  return { share: total > 0 ? round(up / total, 3) : 0, longestSeconds: round(longest, 2) }
}

/** Level seconds the run's fingerprint covers. */
const FINGERPRINT_SECONDS = 20

/** FNV-1a folded to four hex digits. */
function shortHash(text) {
  let h = 0x811c9dc5
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  return ((h ^ (h >>> 16)) & 0xffff).toString(16).padStart(4, '0')
}

/** After `FINGERPRINT_SECONDS`, one hash for each this many level seconds (#3298: level 5's runs parted at 28.5 s, past the steps' end). */
const FINGERPRINT_BLOCK_S = 5

/**
 * The run in one line for the job log (#2527), so two runs of one seed show the step where they part. Its first `FINGERPRINT_SECONDS`
 * are `<level s>:<score>/<live>/<shootable>#<ids>@<view>` a step, `ids` a hash of the shootable targets in the order the
 * model player reads them, `view` of the ride's progress and those targets' distances; then `<from s>+#<hash>` a block of steps.
 */
export function pacingFingerprint(samples) {
  const steps = []
  const blocks = new Map()
  for (const s of samples) {
    const step = `${round(s.t, 2)}:${s.score}/${s.live}/${s.targets}#${shortHash(s.ids.join())}@${shortHash([s.track, ...s.away].map((v) => v.toFixed(4)).join())}`
    if (s.t <= FINGERPRINT_SECONDS) steps.push(step)
    else {
      const from = Math.floor(s.t / FINGERPRINT_BLOCK_S) * FINGERPRINT_BLOCK_S
      blocks.set(from, `${blocks.get(from) ?? ''} ${step}`)
    }
  }
  return [...steps, ...[...blocks].map(([from, text]) => `${from}+#${shortHash(text)}`)].join(' ')
}

/** One row a level second, for pacing.json (`bunch`: the most shootable enemies in one aim-assist circle that second). */
export function pacingTimeline(samples) {
  const rows = []
  for (const s of samples) {
    const t = Math.floor(s.t)
    let row = rows.at(-1)
    if (!row || row.t !== t) {
      row = { t, min: s.targets, max: s.targets, track: round(s.track, 3), waveTell: false, bossTell: false, boss: s.bossStage ?? 'none', bossFramed: false, bunch: 0 }
      rows.push(row)
    }
    row.min = Math.min(row.min, s.targets)
    row.max = Math.max(row.max, s.targets)
    row.waveTell ||= !!s.waveTell
    row.bossTell ||= !!s.bossTell
    row.bossFramed ||= !!s.bossFramed
    row.bunch = Math.max(row.bunch, s.bunch ?? 0)
    if (s.bossStage) row.boss = s.bossStage
    // The second's last step: the boss's phase and its standing weak points as `id hp verdict` (#1273).
    if (s.boss) {
      row.bossPhase = s.boss.phase
      row.bossParts = s.boss.parts.map(bossPartLabel)
    }
  }
  return rows
}

const bossPartLabel = (p) => `${p.id} ${p.hp} ${p.verdict}`

/**
 * The boss fight step by step, one line each time its phase or a weak point's hp or verdict changes (#1273):
 * `49.5 s phase 1: snake-6 1 offscreen`. Printed when a run fails with its boss standing.
 */
export function bossTrace(samples) {
  const lines = []
  let last = ''
  for (const s of samples) {
    if (!s.boss) continue
    const line = `phase ${s.boss.phase}: ${s.boss.parts.map(bossPartLabel).join(', ') || 'none standing'}`
    if (line === last) continue
    last = line
    lines.push(`${s.t.toFixed(1)} s ${line}`)
  }
  return lines
}

/** `level2 pacing: no target 23% of 60 s, longest gap 7.4 s at 31 s (track 0.52)` */
export function pacingSummary(level, m) {
  const gap = m.longestGap
    ? `longest gap ${m.longestGap.seconds.toFixed(1)} s at ${m.longestGap.start.toFixed(0)} s (track ${m.longestGap.track.toFixed(2)})`
    : 'no gap'
  const boss = m.boss
    ? `, boss shootable ${m.boss.framedSeconds.toFixed(1)} of ${m.boss.fightSeconds.toFixed(0)} s${m.boss.beatenAt != null ? ` (beaten at ${m.boss.beatenAt.toFixed(0)} s${m.bossTail ? `, run ends ${m.bossTail.seconds.toFixed(1)} s later${encoreNote(m.bossTail)}` : ''})` : ''}`
    : ''
  return `${level} pacing: no target ${(m.noTargetShare * 100).toFixed(0)}% of ${m.runSeconds.toFixed(0)} s, ${gap}${boss}`
}

/**
 * Problems against the level's `budgets.json` `pacing` ceilings (`longestGapSeconds`, `noTargetShare`, and `afterBossSecondsMax`
 * on `m.bossTail`).
 */
export function pacingBudgetProblems(level, m, budget) {
  if (!budget) return [`no pacing budget for ${level} in budgets.json`]
  const problems = bossTailProblems(level, m.bossTail, budget)
  if (m.longestGapSeconds > budget.longestGapSeconds) {
    const g = m.longestGap
    problems.push(`longest gap ${g.seconds.toFixed(1)} s at ${g.start.toFixed(1)} s (track ${g.track.toFixed(2)}) over budget ${budget.longestGapSeconds} s`)
  }
  if (m.noTargetShare > budget.noTargetShare) {
    problems.push(`no target ${(m.noTargetShare * 100).toFixed(0)}% of the run over budget ${(budget.noTargetShare * 100).toFixed(0)}%`)
  }
  return problems
}

/** How long a boss fight lasts at most (`pacing.ts`: the boss arrives with 20 s of the run left). */
export const BOSS_FIGHT_SECONDS = 20

/**
 * Boss framing (#925): of the boss's fight (from its first `active` sample to its defeat or the run's end, at most `BOSS_FIGHT_SECONDS`),
 * the seconds one of its weak points was shootable (`sight().bossFramed`), and the longest stretch it was not. A ride that
 * turns away from the boss two seconds after she rises leaves the player nothing to fight.
 * @param {{ t: number, bossStage?: string, bossFramed?: boolean }[]} samples
 */
export function bossFraming(samples, end, fightSeconds = BOSS_FIGHT_SECONDS) {
  const first = samples.findIndex((s) => s.bossStage === 'active')
  if (first < 0) return null
  const from = samples[first].t
  // The fight ends at the boss's defeat (a player who beats it early has fought it, not lost sight of it).
  const beaten = samples.find((s, i) => i > first && BEATEN.has(s.bossStage))
  const until = Math.min(end, from + fightSeconds, beaten ? beaten.t : Infinity)
  let framed = 0
  let gap = 0
  let longest = { start: from, seconds: 0 }
  let open = null
  for (let i = first; i < samples.length; i++) {
    const s = samples[i]
    if (s.t >= until) break
    const dt = Math.min(i + 1 < samples.length ? samples[i + 1].t : until, until) - s.t
    if (dt <= 0) continue
    if (s.bossFramed) {
      framed += dt
      open = null
      continue
    }
    gap += dt
    open ??= { start: s.t, seconds: 0 }
    open.seconds += dt
    if (open.seconds > longest.seconds) longest = open
  }
  const window = until - from
  return {
    arrivedAt: round(from, 2),
    beatenAt: beaten ? round(beaten.t, 2) : null,
    fightSeconds: round(window, 2),
    framedSeconds: round(framed, 2),
    framedShare: window > 0 ? round(framed / window, 3) : 0,
    longestUnframed: { start: round(longest.start, 2), seconds: round(longest.seconds, 2) },
    unframedSeconds: round(gap, 2),
  }
}

/** NDC (the larger axis) inside which a weak point is in the central part of the view (#1749): the middle 60% each way. */
export const AIM_CENTRAL = 0.6
/** A window shorter than this is a part's shutter flicking, not a moment to aim in. */
const AIM_MIN_WINDOW_S = 0.5

/**
 * The boss's exposed windows against the rider's aim (#1749): the fight split where its open weak points (`bossOpen`) change,
 * and per window the share shootable with the nearest open part within `AIM_CENTRAL`, and the tallest its body stood on
 * screen (`bossPx`, #2005; null when the samples carry none).
 * @param {{ t: number, bossStage?: string, bossOpen?: string, bossCentre?: number | null, bossPx?: number | null }[]} samples
 * @param {ReturnType<typeof bossFraming>} boss
 */
export function bossAim(samples, boss) {
  if (!boss) return null
  const until = boss.arrivedAt + boss.fightSeconds
  const windows = []
  let cur = null
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]
    if (s.t < boss.arrivedAt || s.bossStage !== 'active') continue
    if (s.t >= until) break
    const dt = Math.min(i + 1 < samples.length ? samples[i + 1].t : until, until) - s.t
    if (dt <= 0 || !s.bossOpen) {
      cur = null
      continue
    }
    if (cur?.open !== s.bossOpen) windows.push((cur = { start: s.t, seconds: 0, central: 0, open: s.bossOpen, px: null }))
    cur.seconds += dt
    if (s.bossPx != null && s.bossPx > (cur.px ?? -1)) cur.px = s.bossPx
    if (s.bossFramed && s.bossCentre != null && s.bossCentre <= AIM_CENTRAL) cur.central += dt
  }
  const timed = windows.filter((w) => w.seconds >= AIM_MIN_WINDOW_S)
  const seconds = timed.reduce((n, w) => n + w.seconds, 0)
  return {
    windows: timed.map((w) => ({ start: round(w.start, 2), seconds: round(w.seconds, 2), open: w.open, centralShare: round(w.central / w.seconds, 3), largestPx: w.px })),
    largestPx: timed.reduce((m, w) => (w.px != null && w.px > (m ?? -1) ? w.px : m), null),
    centralShare: seconds > 0 ? round(timed.reduce((n, w) => n + w.central, 0) / seconds, 3) : 0,
    mostlyCentral: timed.filter((w) => w.central / w.seconds > 0.5).length,
  }
}

/** `open part central 72% of the fight; 9 of 11 windows mostly central; worst 20% at 41.2 s (tail-0,tail-1); largest 310 px tall` */
export function bossAimSummary(a) {
  const worst = a.windows.reduce((w, x) => (!w || x.centralShare < w.centralShare ? x : w), null)
  const tail = worst ? `; worst ${(worst.centralShare * 100).toFixed(0)}% at ${worst.start.toFixed(1)} s (${worst.open})` : ''
  const size = a.largestPx != null ? `; largest ${a.largestPx} px tall` : ''
  return `open part central ${(a.centralShare * 100).toFixed(0)}% of the fight; ${a.mostlyCentral} of ${a.windows.length} windows mostly central${tail}${size}`
}

/**
 * The run after its boss falls (#1006): a boss win with nothing left ends the run 3 s later (#961), but an enemy left
 * alive that the rest of the ride can still bring into reach keeps it going to the timer, often
 * with nothing to shoot. `seconds` runs from the defeat to the run's last sampled moment (`step` past the last sample);
 * `liveAtDefeat` / `liveAtEnd` are the enemies alive then (null when the samples carry no `live`). Null while the boss stands.
 * `seconds` leaves the encore (#2686) out; `encoreSeconds` says how long it was on.
 * @param {{ t: number, bossStage?: string, live?: number, encore?: number | null }[]} samples
 */
export function bossTail(samples, step) {
  const beaten = samples.findIndex((s) => BEATEN.has(s.bossStage))
  if (beaten < 0) return null
  const from = samples[beaten].t
  const last = samples.at(-1)
  const encoreSeconds = samples.filter((s) => s.encore != null).length * step
  return {
    beatenAt: round(from, 2),
    endedAt: round(last.t + step, 2),
    seconds: round(last.t + step - from - encoreSeconds, 2),
    encoreSeconds: round(encoreSeconds, 2),
    liveAtDefeat: samples[beaten].live ?? null,
    liveAtEnd: last.live ?? null,
  }
}

/**
 * The run ends on its boss (#2010, RIDE-KIT rule 4): a level whose run goes on more than `afterBossSecondsMax` after the boss
 * falls fails. A boss left standing is `bossStandingProblems`' to judge, so it passes here.
 */
export function bossTailProblems(level, tail, budget) {
  const max = budget?.afterBossSecondsMax
  if (max == null || !tail || tail.seconds <= max) return []
  return [`${level} run ends ${tail.seconds.toFixed(1)} s after the boss falls at ${tail.beatenAt.toFixed(1)} s, over its ${max} s afterBossSecondsMax`]
}

/**
 * The fight ends the run, never the timer (#2033, RIDE-KIT rule 4): a boss that arrived and never fell fails, with its arrival
 * and the seconds it was shootable. A run with no boss fight passes.
 * @param {ReturnType<typeof bossFraming>} boss
 */
export function bossStandingProblems(level, boss) {
  if (!boss || boss.beatenAt != null) return []
  return [`${level} boss arrived at ${boss.arrivedAt.toFixed(1)} s and never fell, shootable ${boss.framedSeconds.toFixed(1)} s of its ${boss.fightSeconds.toFixed(0)} s fight`]
}

/**
 * The longest the score stood still while the boss took hits (#2252): from the step its hp fell with no points to the
 * score's next move, or to its last such hit if it never moved again. 0 when every hit paid. `hitGap`: the longest between
 * two steps that hit it.
 * @param {{ t: number, score: number, bossHp?: number | null }[]} samples
 */
export function bossScoreStill(samples, step) {
  let worst = { start: 0, seconds: 0 }
  let from = null
  let lastHit = null
  let hitGap = 0
  for (let i = 1; i < samples.length; i++) {
    const [a, b] = [samples[i - 1], samples[i]]
    if (a.bossHp == null || b.bossHp == null) { from = null; continue }
    const hit = b.bossHp < a.bossHp
    if (b.score !== a.score) from = null
    else if (hit) from ??= b.t
    if (from !== null && hit && b.t - from + step > worst.seconds) worst = { start: from, seconds: round(b.t - from + step, 2) }
    if (hit) {
      if (lastHit !== null) hitGap = Math.max(hitGap, b.t - lastHit)
      lastHit = b.t
    }
  }
  return { ...worst, hitGap: round(hitGap, 2) }
}

/**
 * Where the player's chain broke (#2128, #2170): each step whose combo count fell from a 2× chain or better
 * (`COMBO_TIERS`' 4 links), with the chain it lost, the boss's stage at that step and whether it `lapsed` (its window ran
 * out: the hook's `comboLapses` rose) rather than a hazard broke it (a Yeti's snowball let by, the Titan's surge).
 * @param {{ t: number, combo?: number, lapses?: number, bossStage?: string }[]} samples
 */
export function chainLosses(samples) {
  const lost = []
  for (let i = 1; i < samples.length; i++) {
    const [a, b] = [samples[i - 1], samples[i]]
    const before = a.combo ?? 0
    if (before >= 4 && (b.combo ?? 0) < before) {
      lost.push({ t: b.t, chain: before, bossStage: b.bossStage ?? 'none', lapsed: (b.lapses ?? 0) > (a.lapses ?? 0) })
    }
  }
  return lost
}

/**
 * The champion's fight (#2648): from when, seconds until it fell (null when it got away), and the share of its hits still to land.
 * Null on a ride that never met one.
 * @param {{ t: number | null, champion?: { age: number, left: number, beaten: boolean } | null }[]} samples
 */
export function championFight(samples) {
  const fight = samples.filter((s) => s.champion?.age >= 0 && s.t !== null)
  if (!fight.length) return null
  const fell = fight.find((s) => s.champion.beaten)
  return { from: fight[0].t, beatenAfter: fell?.champion.age ?? null, left: fight.at(-1).champion.left }
}

/**
 * A boss fight never runs the chain out (#2170) and its defeat banks it (#2253), so a 2×+ chain that lapses from the boss's
 * arrival on fails. A hazard's break is the boss's own rule and passes.
 */
export function bossChainProblems(level, losses) {
  return losses.filter((l) => l.lapsed && ['active', 'defeated', 'done'].includes(l.bossStage))
    .map((l) => `${level} lost a ${l.chain}-link chain at ${l.t.toFixed(1)} s with the boss ${l.bossStage}`)
}

/** The end of the run an unbeaten boss is held to, and the longest it may be out of sight in it, seconds (#3024). */
const ENDING_SECONDS = 8
const ENDING_OUT_OF_SIGHT_MAX = 1

/**
 * A weak player's ride ends on its boss (#3024): a boss still up at the end that has no part shootable for
 * `ENDING_OUT_OF_SIGHT_MAX` or more of the last `ENDING_SECONDS`, or a 2x+ chain lost in its fight, is a problem.
 * @param {{ t: number, bossStage?: string, bossFramed?: boolean }[]} samples
 */
export function bossEndingProblems(level, samples, end, losses) {
  if (samples.at(-1)?.bossStage !== 'active') return []
  const { longestUnframed: gap } = bossFraming(samples.filter((s) => s.t >= end - ENDING_SECONDS), end)
  const lost = gap.seconds >= ENDING_OUT_OF_SIGHT_MAX ? [`${level}'s unbeaten boss is out of sight ${gap.seconds.toFixed(1)} s from ${gap.start.toFixed(1)} s`] : []
  return [...lost, ...bossChainProblems(level, losses)]
}

/**
 * How a weak player's run ends (#3055): of its last `ENDING_SECONDS`, the seconds with nothing to shoot, whether the boss is
 * shootable as the run stops, and the 2x+ chains that lapsed in its fight. `boss` is its stage then: `active` when unbeaten.
 * @param {{ t: number, targets: number, bossStage?: string, bossFramed?: boolean }[]} samples in level-time order
 */
export function rideEnding(samples, end, losses) {
  const from = end - ENDING_SECONDS
  const emptySeconds = samples.reduce((sum, s, i) => {
    const until = Math.min(samples[i + 1]?.t ?? end, end)
    return s.targets > 0 ? sum : sum + Math.max(0, until - Math.max(s.t, from))
  }, 0)
  const last = samples.at(-1)
  return { emptySeconds: round(emptySeconds, 2), boss: last?.bossStage ?? 'none', bossFramed: !!last?.bossFramed, chainsLost: bossChainProblems('', losses).length }
}

/**
 * The pacing step's boss-chain gate (#2182): `chainKnownOver: "#<open issue>"` (its own key, so it never excuses a pacing
 * ceiling or the boss's framing) warns until that issue lands.
 * @param {{ chainKnownOver?: string } | undefined} budget
 * @param {string[]} problems
 */
export function bossChainGate(budget, problems) {
  return budget?.chainKnownOver ? { fail: [], warn: problems } : { fail: problems, warn: [] }
}

const encoreNote = (tail) => (tail.encoreSeconds ? `, a ${tail.encoreSeconds.toFixed(1)} s encore left out` : '')

export function bossTailSummary(tail) {
  if (!tail) return 'boss never beaten'
  const live = tail.liveAtDefeat != null ? `, ${tail.liveAtDefeat} alive at the defeat, ${tail.liveAtEnd} at the end` : ''
  return `run ends ${tail.seconds.toFixed(1)} s after it falls${encoreNote(tail)} (${tail.beatenAt.toFixed(1)} s to ${tail.endedAt.toFixed(1)} s)${live}`
}

/**
 * Which of a level's pacing problems fail and which only warn. `knownOver: "#<open issue>"` turns them into warnings until that
 * issue lands; with `knownOverOnly: "boss"` only the boss's own problems are excused (its framing floor, a boss left standing),
 * so the gap and share still hold the level.
 * @param {{ knownOver?: string, knownOverOnly?: 'boss' } | undefined} budget
 * @param {string[]} ride `pacingBudgetProblems`
 * @param {string[]} boss `bossStandingProblems` and `bossFramingProblems`
 */
export function pacingGate(budget, ride, boss) {
  if (!budget?.knownOver) return { fail: [...ride, ...boss], warn: [] }
  if (budget.knownOverOnly === 'boss') return { fail: ride, warn: boss }
  return { fail: [], warn: [...ride, ...boss] }
}

/** Problems against the level's `budgets.json` `pacing.bossFramedShare` floor. */
export function bossFramingProblems(m, budget) {
  if (!budget?.bossFramedShare) return []
  if (!m) return ['the boss never reached its fight']
  if (m.framedShare >= budget.bossFramedShare) return []
  return [
    `the boss was shootable ${m.framedSeconds.toFixed(1)} s of its ${m.fightSeconds.toFixed(0)} s fight (${Math.round(m.framedShare * 100)}%, floor ${Math.round(budget.bossFramedShare * 100)}%), ` +
      `longest out of sight ${m.longestUnframed.seconds.toFixed(1)} s from ${m.longestUnframed.start.toFixed(1)} s`,
  ]
}

/** How many enemies in one aim-assist circle make a bunch one sweep clears (#1058): its longest stretch is reported. */
export const BUNCH_SWEEP = 4

/**
 * Challenge (#1058): how hard the run was for the model player. Something shootable at every moment (the gap and share
 * above) is cheapest met by a cluster parked in front of the camera; these push back.
 * - `scoreShare`: its final score over the level's `maxScore` (the stars' ratio; the score carries the combo multiplier, so it
 *   can pass 1), and `baseScoreShare`: its kills' points before the multiplier over `maxScore`.
 * - `killShare`: enemies it killed over enemies that came into play (`runTally()`).
 * - `bunching`: per level second, the most shootable enemies inside one aim-assist circle (`sight().bunch`); the seconds'
 *   90th percentile and the longest stretch of seconds with `BUNCH_SWEEP` or more.
 * - `bossSeconds`: the boss's arrival to its defeat; null when it was not beaten.
 * @param {{ t: number, bunch?: number }[]} samples
 * @param {{ score: number, maxScore: number, spawned: number, killed: number, basePoints?: number }} run
 * @param {ReturnType<typeof bossFraming>} boss
 */
export function challengeMetrics(samples, run, boss) {
  const seconds = []
  for (const s of samples) {
    const t = Math.floor(s.t)
    const row = seconds.at(-1)
    if (row?.t === t) row.max = Math.max(row.max, s.bunch ?? 0)
    else seconds.push({ t, max: s.bunch ?? 0 })
  }
  const sorted = seconds.map((r) => r.max).sort((a, b) => a - b)
  const p90 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.9) - 1)] : 0
  let longest = null
  let open = null
  for (const r of seconds) {
    if (r.max >= BUNCH_SWEEP && open && r.t === open.start + open.seconds) open.seconds++
    else open = r.max >= BUNCH_SWEEP ? { start: r.t, seconds: 1 } : null
    if (open && (!longest || open.seconds > longest.seconds)) longest = { ...open }
  }
  return {
    scoreShare: run.maxScore > 0 ? round(run.score / run.maxScore, 3) : 0,
    baseScoreShare: run.maxScore > 0 ? round((run.basePoints ?? 0) / run.maxScore, 3) : 0,
    killShare: run.spawned > 0 ? round(run.killed / run.spawned, 3) : 0,
    killed: run.killed,
    spawned: run.spawned,
    bunchingP90: p90,
    bunchingMax: sorted.at(-1) ?? 0,
    longestBunch: longest,
    bossSeconds: boss?.beatenAt != null ? round(boss.beatenAt - boss.arrivedAt, 2) : null,
  }
}

/** `score 186% of max (base 72%), killed 92% (120 of 130), bunching p90 3 (4+ for 6 s from 12 s), boss down in 7.5 s` */
export function challengeSummary(c) {
  const bunch = c.longestBunch ? ` (${BUNCH_SWEEP}+ for ${c.longestBunch.seconds} s from ${c.longestBunch.start} s)` : ''
  const boss = c.bossSeconds != null ? `, boss down in ${c.bossSeconds.toFixed(1)} s` : ', boss not beaten'
  return `score ${(c.scoreShare * 100).toFixed(0)}% of max (base ${(c.baseScoreShare * 100).toFixed(0)}%), killed ${(c.killShare * 100).toFixed(0)}% (${c.killed} of ${c.spawned}), ` +
    `bunching p90 ${c.bunchingP90}${bunch}${boss}`
}

/**
 * A level's challenge limits: budgets.json `challenge._default` under its own `challenge.<level>` (#1058). A separate section
 * from `pacing`, with its own `knownOver`, so excusing an easy level never excuses a gap.
 * The share gate is on `baseScoreShare`: with the combo multiplier the final score runs 1.8 to 3.0 times `maxScore` in the
 * ride review, so a ceiling on it would say nothing a level's tuning can change. The final score's band across levels is
 * `src/levels/scoreBand.ts` `finalBandProblems` (#2073), which needs all ten reviews at once.
 * @returns {{ baseScoreShareMax?: number, bunchingP90Max?: number, bossSecondsMin?: number, knownOver?: string }}
 */
export function challengeBudget(budgets, level) {
  const section = budgets?.challenge ?? {}
  return { ...section._default, ...section[level] }
}

/** Problems against the limits, as `{ fail, warn }`: all warnings while `knownOver` names the issue that fixes the level. */
export function challengeGate(c, budget) {
  const problems = []
  if (budget.baseScoreShareMax != null && c.baseScoreShare > budget.baseScoreShareMax) {
    problems.push(`base score ${(c.baseScoreShare * 100).toFixed(0)}% of max over ${(budget.baseScoreShareMax * 100).toFixed(0)}%`)
  }
  if (budget.bunchingP90Max != null && c.bunchingP90 > budget.bunchingP90Max) {
    problems.push(`bunching p90 ${c.bunchingP90} in one aim-assist circle over ${budget.bunchingP90Max}`)
  }
  if (budget.bossSecondsMin != null && c.bossSeconds != null && c.bossSeconds < budget.bossSecondsMin) {
    problems.push(`boss down in ${c.bossSeconds.toFixed(1)} s, under ${budget.bossSecondsMin} s`)
  }
  return budget.knownOver ? { fail: [], warn: problems } : { fail: problems, warn: [] }
}

/**
 * The run's score by where it came from (#1746, #2011): `scoreBy`'s sources, largest first, and `other` for what none
 * of them tallied (absent when every point is named, as it should be: a nonzero `other` is a source the e2e hook misses).
 */
export function scoreBySource(score, scoreBy) {
  // A source back at 0 (`kills mid-pop` once every pop has ended) is left out.
  const by = Object.entries(scoreBy).filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1])
  const other = Math.round(score - by.reduce((n, [, v]) => n + v, 0))
  if (other !== 0) by.push(['other', other])
  return by
}

/** `scoreBySource` as the review prints it: `score 1200: kills 800, combo 400`. */
export const scoreBySummary = (score, scoreBy) => `score ${score}: ${scoreBySource(score, scoreBy).map(([k, v]) => `${k} ${v}`).join(', ')}`

/**
 * The run's trick shots (#2459): their share of its score, how often each was called, and the shortest game seconds from one
 * call to the next (null under two calls). The design holds the share at 5-15% for the default player, two kinds a level.
 */
export function trickMetrics(score, scoreBy, calls) {
  const kinds = {}
  for (const { call } of calls) kinds[call] = (kinds[call] ?? 0) + 1
  const gaps = calls.slice(1).map(({ at }, i) => at - calls[i].at)
  return { share: score > 0 ? round((scoreBy.tricks ?? 0) / score, 3) : 0, kinds, closest: gaps.length ? round(Math.min(...gaps), 2) : null }
}

/** `trickMetrics` as the review prints it. */
export function trickSummary({ share, kinds, closest }) {
  const calls = Object.entries(kinds).map(([call, n]) => `${n} ${call}`).join(', ') || 'none'
  return `tricks: ${(share * 100).toFixed(1)}% of the score, ${calls}${closest === null ? '' : `, at least ${closest.toFixed(1)} s apart`}`
}
