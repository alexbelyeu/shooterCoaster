/**
 * Settled level steps (#471): the same level, step by step, on any runner.
 *
 * A fixed `timerStep` alone doesn't make a run repeatable. Waves, enemy mounts, fly-ins ending (`entered`) and boss
 * arrivals go through React state, so they land a frame or more after the frame that caused them, and how many frames
 * depends on the runner (a slow frame can run before React's queued render). At 0.5 s of level time a frame, one frame of
 * that latency moved enemies half a second: the pacing gaps and the ride shot's enemy count differed between runs and
 * between a local session and CI.
 *
 * `__SC_STEP_SETTLED__(step, settled)` advances level time `step` seconds on one frame, then holds it (`timerStep` 0:
 * level timer, game clock and ride all stand still) until React has gone quiet: a held frame, at least `MIN_HELD_FRAMES` after
 * the step, with no commit since the last one, a message posted on that frame answered (so the tasks React queued
 * before it have run) and no render work pending on any React root (`renderPending`). Then it calls
 * `settled()`, which samples, holds on (`'hold'`: no step yet, e.g. while the level scene loads) or stops the run
 * (`false`, handing level time back to the frame time), and takes the next step (`step` seconds, or the number
 * `settled()` returned: a coarser step to ride quickly up to what is sampled, #1917). Every step is thus taken from the same
 * settled state whatever the frame rate; only the number of held frames between steps varies.
 *
 * React reports commits, with their root, to the devtools hook, which `installSettledStepper` defines before the page's
 * scripts run (`ctx.addInitScript`); React reads it once, as it loads. Passed to the page as a function, so it is
 * self-contained.
 */
export function installSettledStepper() {
  // Held frames a step waits at least, quiet or not (#1107): a step's effect can take more than one frame to reach what is
  // sampled without any React commit (the game clock advanced by one frame callback and read by another that ran before
  // it, then a world matrix only the next render updates). On the first quiet frame the Yeti's fists were sampled where a
  // swing began on a fast runner and where it went on a slow one, and the pacing gate's share moved 4 points on CI.
  const MIN_HELD_FRAMES = 3
  // Every root React has committed (react-dom's and R3F's). A concurrent render yields to the browser every few ms and
  // goes on in a new scheduler task, posted after the probe message, so the probe answered and no commit since is not
  // quiet (#1582): in level 8's ride, 8 of 21 runs had a frame quiet by those two with react-dom's root's render task
  // still queued (without this check, 2 of 21 runs had sampled 65 draws instead of 58). Pending: a render task queued (`callbackNode`), or a
  // finished render whose commit waits on suspensey resources (`cancelPendingCommit`) or a throttle timeout
  // (`timeoutHandle`). React 19's FiberRoot fields, in react-dom's and R3F's reconciler alike.
  const probe = { commits: 0, roots: new Set() }
  const renderPending = () => {
    for (const root of probe.roots) {
      if (root.callbackNode != null || root.cancelPendingCommit != null || root.timeoutHandle !== -1) return true
    }
    return false
  }
  if (!window.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      isDisabled: false,
      renderers: new Map(),
      inject: () => 1,
      checkDCE: () => {},
      onCommitFiberRoot: (_id, root) => { probe.commits++; probe.roots.add(root) },
      onPostCommitFiberRoot: () => { probe.commits++ },
      onCommitFiberUnmount: () => {},
    }
  }
  window.__SC_STEP_SETTLED__ = (step, settled) => {
    const s = window.__SC_TEST__
    const run = { steps: 0, heldFrames: 0, heldSinceStep: 0, done: false }
    const channel = new MessageChannel()
    let answered = true
    channel.port1.onmessage = () => { answered = true }
    let stepped = false
    let heldSinceStep = 0
    let seen = probe.commits
    let quiet = false
    s.timerStep = 0
    // Registered after the game's own frame callback, so it runs after it on every frame: the step set here is
    // taken by exactly one game frame, the next one.
    const frame = () => {
      // Held on every frame, not only after a step (#1557): the ride cleared `timerStep` after starting the stepper, so
      // level time ran on the frame time from the level's mount to the first step (up to 1 s a frame on a slow runner),
      // and every later step landed on a different grid of level times.
      s.timerStep = 0
      if (stepped) {
        stepped = false
        quiet = false
        heldSinceStep = 0
      } else {
        run.heldFrames++
        heldSinceStep++
        quiet = heldSinceStep >= MIN_HELD_FRAMES && answered && probe.commits === seen && !renderPending()
      }
      // Held frames since the last step, for a caller that reads what a held frame drew (the pacing step's flicker probe, #2035).
      run.heldSinceStep = heldSinceStep
      seen = probe.commits
      if (answered) {
        answered = false
        channel.port2.postMessage(0)
      }
      // `run.overdue`: the caller's deadline passed, settled or not.
      const next = quiet || run.overdue ? settled(run) : 'hold'
      if (next === false) {
        s.timerStep = null
        run.done = true
        channel.port1.close()
        return
      }
      if (next !== 'hold') {
        s.timerStep = typeof next === 'number' ? next : step
        stepped = true
        run.steps++
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    return run
  }
}
