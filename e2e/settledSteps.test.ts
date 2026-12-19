import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installSettledStepper } from './settledSteps.mjs'

/**
 * Drives `__SC_STEP_SETTLED__` frame by frame with a fake page: `frame()` runs one rAF, `commit()` is a React commit
 * reported to the devtools hook, `answer()` delivers the posted message. Pins the contract the pacing gate's repeatability
 * rests on (#471, #1107): a step is taken by exactly one frame, and `settled()` runs only on a quiet frame at least three
 * held frames after it.
 */
type Run = { steps: number; heldFrames: number; done: boolean; overdue?: boolean }
type Settled = (run: Run) => boolean | 'hold' | undefined

let rafQueue: (() => void)[]
let port1: { onmessage: (() => void) | null; closed: boolean }
let pending: number
let win: Record<string, any>

function frame() {
  const queued = rafQueue
  rafQueue = []
  queued.forEach((cb) => cb())
}
function answer() {
  while (pending > 0) {
    pending--
    port1.onmessage?.()
  }
}
/** A React root as the devtools hook gets it: no render task, suspended commit or commit timeout pending. */
const idleRoot = () => ({ callbackNode: null as object | null, cancelPendingCommit: null as (() => void) | null, timeoutHandle: -1 })
let root: ReturnType<typeof idleRoot>
const commit = () => win.__REACT_DEVTOOLS_GLOBAL_HOOK__.onCommitFiberRoot(1, root)

beforeEach(() => {
  rafQueue = []
  pending = 0
  root = idleRoot()
  win = { __SC_TEST__: { timerStep: null } }
  vi.stubGlobal('window', win)
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => rafQueue.push(cb))
  vi.stubGlobal(
    'MessageChannel',
    class {
      port1 = { onmessage: null, closed: false, close() { this.closed = true } }
      port2 = { postMessage: () => { pending++ } }
      constructor() {
        port1 = this.port1
      }
    },
  )
  installSettledStepper()
})
afterEach(() => vi.unstubAllGlobals())

/** Runs frames, answering each message at once, until `settled` has been called `calls` times; returns the frames run. */
function framesUntil(calls: () => number, target: number, max = 50) {
  let n = 0
  while (calls() < target && n < max) {
    frame()
    answer()
    n++
  }
  return n
}

describe('installSettledStepper', () => {
  it('keeps a devtools hook React already installed', () => {
    const hook = { renderers: new Map() }
    win.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook
    installSettledStepper()
    expect(win.__REACT_DEVTOOLS_GLOBAL_HOOK__).toBe(hook)
  })

  it('holds level time, then takes each step on exactly one frame', () => {
    let calls = 0
    const run: Run = win.__SC_STEP_SETTLED__(0.5, () => (++calls <= 2 ? true : false))
    expect(win.__SC_TEST__.timerStep).toBe(0)
    framesUntil(() => calls, 1)
    // The frame that settled set the step; the next frame (the game's, then ours) takes it and holds again.
    expect(win.__SC_TEST__.timerStep).toBe(0.5)
    expect(run.steps).toBe(1)
    frame()
    expect(win.__SC_TEST__.timerStep).toBe(0)
    framesUntil(() => calls, 3)
    expect(run.done).toBe(true)
    expect(run.steps).toBe(2)
    expect(win.__SC_TEST__.timerStep).toBeNull()
    expect(port1.closed).toBe(true)
    // A finished run asks for no more frames.
    expect(rafQueue).toHaveLength(0)
  })

  it('holds level time on every held frame, even after a caller clears timerStep', () => {
    let calls = 0
    win.__SC_STEP_SETTLED__(0.5, () => (++calls === 1 ? true : 'hold'))
    // What the ride did before #1557: level time ran on the frame time until the first step.
    win.__SC_TEST__.timerStep = null
    frame()
    expect(win.__SC_TEST__.timerStep).toBe(0)
    framesUntil(() => calls, 1)
    frame()
    win.__SC_TEST__.timerStep = null
    frame()
    expect(win.__SC_TEST__.timerStep).toBe(0)
  })

  it('waits at least three held frames after a step, even when React is quiet', () => {
    let calls = 0
    win.__SC_STEP_SETTLED__(0.5, () => (++calls === 1 ? true : 'hold'))
    // Before any step: three held frames before the first settled() call.
    expect(framesUntil(() => calls, 1)).toBe(3)
    // The stepping frame, then three held frames.
    expect(framesUntil(() => calls, 2)).toBe(4)
  })

  it('does not settle while React keeps committing', () => {
    let calls = 0
    win.__SC_STEP_SETTLED__(0.5, () => { calls++; return 'hold' })
    for (let i = 0; i < 10; i++) {
      commit()
      frame()
      answer()
    }
    expect(calls).toBe(0)
    // The first quiet frame after the last commit settles.
    frame()
    answer()
    expect(calls).toBe(1)
  })

  it('does not settle until the posted message is answered', () => {
    let calls = 0
    win.__SC_STEP_SETTLED__(0.5, () => { calls++; return 'hold' })
    for (let i = 0; i < 6; i++) frame()
    expect(calls).toBe(0)
    answer()
    frame()
    expect(calls).toBe(1)
  })

  it('does not settle while a root React committed has render work pending (#1582)', () => {
    let calls = 0
    win.__SC_STEP_SETTLED__(0.5, () => { calls++; return 'hold' })
    commit()
    // A concurrent render that yielded to the browser: no commit, the message answered, its task still queued.
    root.callbackNode = {}
    framesUntil(() => calls, 1, 10)
    expect(calls).toBe(0)
    // A finished render whose commit waits on suspensey resources, then on a throttle timeout.
    root.callbackNode = null
    root.cancelPendingCommit = () => {}
    framesUntil(() => calls, 1, 10)
    expect(calls).toBe(0)
    root.cancelPendingCommit = null
    root.timeoutHandle = 7
    framesUntil(() => calls, 1, 10)
    expect(calls).toBe(0)
    root.timeoutHandle = -1
    expect(framesUntil(() => calls, 1)).toBe(1)
  })

  it("a number settled() returns is that step's size; the run's own step comes back after (#1917)", () => {
    let calls = 0
    const run: Run = win.__SC_STEP_SETTLED__(0.1, () => (++calls === 1 ? 2 : calls === 2 ? undefined : false))
    framesUntil(() => calls, 1)
    expect(win.__SC_TEST__.timerStep).toBe(2)
    frame()
    framesUntil(() => calls, 2)
    expect(win.__SC_TEST__.timerStep).toBe(0.1)
    expect(run.steps).toBe(2)
  })

  it("'hold' takes no step; a passed deadline settles a busy page", () => {
    let calls = 0
    const run: Run = win.__SC_STEP_SETTLED__(0.5, () => { calls++; return 'hold' })
    framesUntil(() => calls, 3)
    expect(run.steps).toBe(0)
    expect(win.__SC_TEST__.timerStep).toBe(0)
    const before = calls
    run.overdue = true
    commit()
    frame()
    expect(calls).toBe(before + 1)
  })
})
