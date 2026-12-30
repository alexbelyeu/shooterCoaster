/**
 * `--frame-ms <n>` (#3069): every page of the smoke draws no more than one frame every `n` ms, its main thread busy for most of
 * it, as a nightly runner at ~1 s a frame does. CDP's CPU throttle slows no software renderer (another process), so its rate
 * says little about the frame. An init script: runs before the game loads.
 */
export function slowFrames(ms) {
  /** The part of a frame left to timers, input and the test's own calls: none at all starves them for good. */
  const FREE = 0.2
  const request = window.requestAnimationFrame.bind(window)
  const queued = new Map()
  let ids = 0
  let waiting = false
  const frame = (time) => {
    const until = performance.now() + ms * (1 - FREE)
    waiting = false
    const due = [...queued]
    for (const [id, callback] of due) {
      // One callback may cancel a later one.
      if (!queued.delete(id)) continue
      callback(time)
    }
    while (performance.now() < until);
  }
  window.requestAnimationFrame = (callback) => {
    queued.set(++ids, callback)
    if (!waiting) {
      waiting = true
      setTimeout(() => request(frame), ms * FREE)
    }
    return ids
  }
  window.cancelAnimationFrame = (id) => queued.delete(id)
}
