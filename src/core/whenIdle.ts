/** Runs `fn` once the main thread is idle, or after `timeoutMs` (a timer where `requestIdleCallback` is missing: Safari). */
export function whenIdle(fn: () => void, timeoutMs = 3000): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: timeoutMs })
  else setTimeout(fn, Math.min(timeoutMs, 500))
}
