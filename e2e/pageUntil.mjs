/** When a wait inside the page gives up: after `ms` and `frames`, both, or after no frame for `stallMs`. */
export const UNTIL_LIMITS = { ms: 15_000, frames: 30, stallMs: 40_000 }

/**
 * Runs in the page: defines `__SC_UNTIL__(check)`, that check's `until(what, find)`, which returns what `find` does once it is truthy.
 * Never on seconds alone: one long stall failed a sign the next frame would have drawn (#3127).
 */
export function installPageUntil(limits) {
  const state = () => {
    const t = window.__SC_TEST__
    const { phase, timeScale, combo } = t.stats()
    const $ = (sel) => document.querySelector(sel)
    const up = ['.hud-frenzy', '.hud-combo-call', '.wave-banner', '.wave-line', '.hud-showstopper', '.hud-showstopper-hint:not(.is-waiting)'].filter($)
    return `phase ${phase}, timeScale ${timeScale}, chain ${combo}, meter "${$('.hud-combo')?.className}" at ${$('.hud-combo-count')?.textContent}, rocket ${t.showstopper ? 'loaded' : 'not loaded'}, card "${$('.wave-card')?.textContent}", up: ${up.join(' ') || 'nothing'}`
  }
  window.__SC_UNTIL__ = (check) => async (what, find) => {
    const drawn = () => window.__SC_TEST__.frames
    const from = { frames: drawn(), at: performance.now() }
    let last = from
    let longest = 0
    for (;;) {
      const found = find()
      if (found) return found
      const now = { frames: drawn(), at: performance.now() }
      const still = now.at - last.at
      longest = Math.max(longest, still)
      if (now.frames !== last.frames) last = now
      const frames = now.frames - from.frames
      const ms = now.at - from.at
      if (still >= limits.stallMs || (ms >= limits.ms && frames >= limits.frames))
        throw new Error(`${check}: timed out waiting for ${what} after ${(ms / 1000).toFixed(1)} s and ${frames} frames, the longest ${(longest / 1000).toFixed(1)} s (${state()})`)
      await new Promise((r) => setTimeout(r, 10))
    }
  }
}
