/** The pacing step: a whole run against its budgets.json `pacing` ceilings. */
import { arg } from '../../scripts/headless.mjs'
import { bossAimSample } from '../rideFigures.mjs'
import { PLAYER_HITS_PER_SECOND, bossAim, bossChainGate, bossChainProblems, bossFraming, bossFramingProblems, bossStandingProblems, bossTail, bossTrace, chainLosses, challengeBudget, challengeGate, challengeMetrics, pacingBudgetProblems, pacingFingerprint, pacingGate, pacingMetrics, pacingTimeline, samplingCutShort } from '../pacingMetric.mjs'
import { FLICKER_PROBE, flickerGate, flickerProblems, sceneFlicker } from '../../scripts/flicker.mjs'
import { isPlaceholder } from '../placeholderBudget.mjs'
import { BUDGETS, FRAME_DEADLINE_MS, MIN_FRAMES, PLAN, SEED } from '../smokeConfig.mjs'
import { gatePrograms, programsAfterWarmup } from '../smokeBudgets.mjs'
import { LEVEL_READY_MS } from './level.mjs'

/** Level seconds a pacing step (settled steps, `settledSteps.mjs`: the same run on any runner): 0.5 is 120 steps a run. */
export const PACING_STEP = Number(arg('pacing-step', 0.5))

/** Pacing (#450): the whole run played (#925: `PLAYER_HITS_PER_SECOND` on what the rider can shoot), sampled once a settled step; `rideRate` 1 rides as at 60 fps, so the rider meets each wave where a player would. */
export async function pacingCheck(page, id) {
  const problems = []
  const started = await page.evaluate(([lid, seed, step, rate, size]) => {
    const s = window.__SC_TEST__
    s.rideRate = 1
    s.holdLevelTime = false
    // Fired from the settled step, not a frame (#1273): every run's hits see the same targets.
    s.autoFire(true, rate, true)
    const run = { samples: [], probes: [], end: null, done: false }
    s.pacingRun = run
    // The flicker probe (#2035): the scene without the gun (#3068) drawn down after the render, on every frame from a step's third held one, so what a
    // step reads is the settled frame it samples. Drawn on the third alone, a wave React mounted after it was missing from the
    // picture, and level 5 read 9 or 10 spikes on the same ride (#2836). Not on the first two: a draw reads the whole canvas
    // back and waits for the GPU (~50 ms on SwiftShader), and no step settles before its third.
    s.probeScene(size, () => run.stepper?.heldSinceStep >= 2)
    run.stepper = window.__SC_STEP_SETTLED__(step, () => {
      // The step deadline below passed (#535): stop where the run is.
      if (run.abort) return false
      const w = s.nextWave()
      const st = s.stats()
      // No step until the level's waves are registered: the scene, its timer and ride mount together, settled.
      if (!w && !run.samples.length) return 'hold'
      // The challenge measures (#1058) read the run's score and enemies as they stand at its last step.
      run.score = st.score
      run.tally = s.runTally()
      if (st.phase === 'playing' && w) {
        run.end ??= w.levelTime + st.timeRemaining
        // What the rider can shoot (#925): in view, readable and in sight, not every enemy whose centre projects on screen.
        const v = s.sight()
        const away = new Map(s.enemies().map((e) => [e.id, e.distance]))
        // By id: targets register in the order React mounts them, which a slow runner changes (#3298).
        const ids = v.ids.toSorted()
        run.samples.push({
          score: st.score, ids, away: ids.map((i) => away.get(i) ?? 0),
          t: v.levelTime, targets: v.shootable, hidden: v.occluded, specks: v.tiny, track: s.rideProgress, live: st.liveEnemies,
          waveTell: w.due != null && v.levelTime >= w.due - s.waveTellSeconds, bossTell: v.bossStage === 'incoming',
          encore: v.encore, bossStage: v.bossStage, bossFramed: v.bossFramed, bunch: v.bunch, ...(v.boss ? { boss: v.boss } : {}),
          combo: st.combo, lapses: st.comboLapses,
          exposed: s.boss().exposed.map(({ id, open, onScreen, ndcX, ndcY }) => ({ id, open, onScreen, ndcX, ndcY })),
        })
        // The encore (#2686) is left out of every measure here, the flicker's too: its prizes' bursts are kills, and the ceilings were set before it.
        if (v.encore == null) run.probes.push({ t: v.levelTime, luma: s.sceneLuma() })
        // This step's hits after its sample, on the settled state the sample read (#1273): the next sample sees what they killed.
        s.playerFire()
      } else if (run.samples.length) {
        run.done = true
        return false
      }
    })
    run.maxScore = s.levels().find((l) => l.id === lid)?.maxScore ?? 0
    s.startLevel(lid, seed)
    return s.frames
  }, [id, SEED, PACING_STEP, PLAYER_HITS_PER_SECOND, FLICKER_PROBE])
  let last = { frames: started, at: Date.now() }
  // A step that never settles (React committing on every held frame, or a level that never registers its waves) would hold
  // until the job's timeout (#535): each step gets FRAME_DEADLINE_MS, the first the level's load (LEVEL_READY_MS) on top.
  let lastStep = { steps: 0, held: 0, at: Date.now() }
  for (;;) {
    await page.waitForTimeout(2000)
    const now = await page.evaluate(() => {
      const s = window.__SC_TEST__
      const { done, stepper } = s.pacingRun
      return { done, frames: s.frames, steps: stepper.steps, held: stepper.heldFrames, waves: s.nextWave() != null }
    })
    if (now.done) break
    if (now.frames !== last.frames) last = { frames: now.frames, at: Date.now() }
    else if (Date.now() - last.at > FRAME_DEADLINE_MS) {
      problems.push(`render loop stalled (no frame in ${(FRAME_DEADLINE_MS / 1000).toFixed(0)} s)`)
      break
    }
    if (now.steps !== lastStep.steps) lastStep = { steps: now.steps, held: now.held, at: Date.now() }
    else if (Date.now() - lastStep.at > FRAME_DEADLINE_MS + (now.steps ? 0 : LEVEL_READY_MS) && now.held - lastStep.held >= MIN_FRAMES) {
      const seconds = ((Date.now() - lastStep.at) / 1000).toFixed(0)
      problems.push(now.waves
        ? `never settled: step ${now.steps + 1} held ${now.held - lastStep.held} frames over ${seconds} s (React kept committing)`
        : `the level registered no waves: nextWave() still null after ${seconds} s`)
      // `overdue` calls the settled callback on the next frame, quiet or not, and `abort` stops the run there.
      await page.evaluate(() => {
        const run = window.__SC_TEST__.pacingRun
        run.abort = true
        run.stepper.overdue = true
      })
      break
    }
  }
  const { samples, probes, end, stepper, score, maxScore, tally } = await page.evaluate(() => {
    window.__SC_TEST__.probeScene(null)
    return window.__SC_TEST__.pacingRun
  })
  if (!samples.length) return { id: 'pacing', level: id, problems: [...problems, 'no playing frame sampled'], pacing: null, timeline: [] }
  console.log(`     ${id} fingerprint (${stepper.heldFrames} held): ${pacingFingerprint(samples)}`)
  const pacing = pacingMetrics(samples, end)
  pacing.boss = bossFraming(samples, end)
  pacing.bossAim = bossAim(samples.map(({ exposed, ...s }) => ({ ...s, ...bossAimSample(exposed) })), pacing.boss)
  pacing.bossTail = bossTail(samples, PACING_STEP)
  pacing.chainLosses = chainLosses(samples)
  pacing.challenge = challengeMetrics(samples, { score, maxScore, ...tally }, pacing.boss)
  pacing.flicker = sceneFlicker(probes)
  const shaders = await programsAfterWarmup(page)
  if (samplingCutShort(samples, end, PACING_STEP)) problems.push(`sampling stopped at ${samples.at(-1).t.toFixed(1)} s of ${end.toFixed(0)} s`)
  const report = { id: 'pacing', level: id, problems, samples: samples.length, heldFrames: stepper.heldFrames, pacing, timeline: pacingTimeline(samples), shaders }
  // The phone report (#2288) has no ceilings: only a broken run is a problem.
  if (PLAN.phone) return report
  gatePrograms(problems, shaders)
  // Overgrowth (#1415): the player cuts creepers on a level that grows them, and no other level grows one.
  const creepers = await page.evaluate((lid) => ({
    grows: window.__SC_TEST__.levels().find((l) => l.id === lid)?.overgrowth ?? false,
    ...window.__SC_TEST__.overgrowth(),
  }), id)
  pacing.overgrowth = creepers
  if (creepers.grows && creepers.cut === 0) problems.push(`overgrowth: ${creepers.grown} creepers grown, none cut`)
  if (!creepers.grows && creepers.grown > 0) problems.push(`overgrowth: ${creepers.grown} creepers grown on a level without it`)
  const budget = BUDGETS.pacing?.[id]
  // A placeholder is filled by the caller once the page's errors are counted too (`fillPlaceholderBudget`).
  const placeholder = isPlaceholder(budget) ? pacing : null
  const { fail, warn } = placeholder
    ? { fail: [], warn: [] }
    : pacingGate(budget, pacingBudgetProblems(id, pacing, budget), [...bossStandingProblems(id, pacing.boss), ...bossFramingProblems(pacing.boss, budget)])
  if (warn.length) console.log(`     WARN pacing over budget (known, ${budget.knownOver}): ${warn.join('; ')}`)
  problems.push(...fail)
  // A boss fight never runs the chain out (#2170, #2182): a 2×+ chain that lapses with the boss active fails.
  const chain = bossChainGate(budget, bossChainProblems(id, pacing.chainLosses))
  if (chain.warn.length) console.log(`     WARN chain lost in the boss fight (known, ${budget.chainKnownOver}): ${chain.warn.join('; ')}`)
  problems.push(...chain.fail)
  const challenge = challengeBudget(BUDGETS, id)
  const hard = challengeGate(pacing.challenge, challenge)
  if (hard.warn.length) console.log(`     WARN too easy (known, ${challenge.knownOver}): ${hard.warn.join('; ')}`)
  problems.push(...hard.fail)
  // Flicker (#2035, RIDE-KIT rule 8): no region of the screen spikes more than the level's ceiling.
  const flicker = flickerGate(budget, flickerProblems(id, pacing.flicker, budget))
  if (flicker.warn.length) console.log(`     WARN flicker over budget (known, ${budget.flickerKnownOver}): ${flicker.warn.join('; ')}`)
  problems.push(...flicker.fail)
  // Cut the rope bridge (#1417): the model player shoots level 8's two ropes while its pack is aboard and sends riders down.
  const bridge = await page.evaluate(() => window.__SC_TEST__.bridge())
  if (bridge) {
    pacing.bridge = bridge
    if (bridge.cutAt === null) problems.push(`the rope bridge was never cut (${bridge.cuts} of 2 ropes)`)
    else if (!bridge.fell) problems.push(`the rope bridge was cut at ${bridge.cutAt.toFixed(1)} s with no rider on it`)
  }
  // A run that fails with its boss standing prints the fight step by step (#1273): CI's log names the stall's cause.
  if (problems.length && pacing.boss && pacing.boss.beatenAt == null) for (const line of bossTrace(samples)) console.log(`     ${line}`)
  return { ...report, placeholder }
}
