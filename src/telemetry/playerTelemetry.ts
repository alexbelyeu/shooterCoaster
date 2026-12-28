/** Player telemetry (#373): one beacon per page load; `main.tsx` installs it behind the Web Analytics gate. */
import type { BrokenStage } from '@/app/analyticsEvents'
import { isInternalBrowser, type FlagStorage } from '@/app/analyticsGate'
import { isChunkFailure } from '@/core/staleBuild'
import {
  addFrame,
  buildReport,
  cleanMessage,
  createLevelFrames,
  detectWebGpu,
  firstStackFrame,
  isGameError,
  MAX_LEVELS,
  percentileMs,
  recordError,
  type ErrorEntry,
  type GpuNavigator,
  type LevelFrames,
} from './telemetryReport'

export const TELEMETRY_ENDPOINT = '/api/telemetry'

const errors: ErrorEntry[] = []
const levels = new Map<string, LevelFrames>()
/** The current run's frames alone: `levels` adds up every run of a level, quits included. */
let ride = createLevelFrames('')
let rideRunId = -1
let contextLost = 0
let gpu: string | null = null
let webgpu: boolean | null = null
let active = false

export const telemetryActive = () => active

export function recordFrame(runId: number, level: string, ms: number, quality: string, dpr: number): void {
  if (runId !== rideRunId) {
    rideRunId = runId
    ride = createLevelFrames(level)
  }
  addFrame(ride, ms)
  let lf = levels.get(level)
  if (!lf) {
    if (levels.size >= MAX_LEVELS) return
    lf = createLevelFrames(level)
    levels.set(level, lf)
  }
  addFrame(lf, ms)
  lf.quality = quality
  lf.dpr = dpr
}

/** The current (or just finished) run's p95 frame time (#2967); 0 when none of its frames counted. */
export const rideP95Ms = () => percentileMs(ride.hist, ride.frames, 0.95)

/** The unmasked renderer where the browser offers it (newer Chrome returns it from RENDERER anyway). */
export function rendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string | null {
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '') || null
  } catch {
    return null
  }
}

export function noteRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): void {
  gpu ??= rendererName(gl)
}

/** `onBroke` hears each uncaught error of the game's own and each lost WebGL context as it happens (#2986). */
export function installTelemetry(version: string, storage: FlagStorage | null, onBroke: (stage: BrokenStage) => void): void {
  if (active) return
  active = true
  // Phones and tablets, as `useRenderBudget`'s `isCoarsePointer`.
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const origin = window.location.origin
  const note = (err: unknown, stack: unknown, filename?: string) => {
    const text = cleanMessage(err)
    if (!isGameError(filename, text, stack, origin)) return
    recordError(errors, text, firstStackFrame(stack))
    onBroke(isChunkFailure(err) ? 'chunk' : 'error')
  }
  window.addEventListener('error', (e) => note(e.error ?? e.message, e.error?.stack, e.filename))
  window.addEventListener('unhandledrejection', (e) => note(e.reason, (e.reason as Error | undefined)?.stack))
  // The event doesn't bubble: capture it on its way to the canvas.
  window.addEventListener(
    'webglcontextlost',
    () => {
      contextLost++
      onBroke('context_lost')
    },
    true,
  )
  void detectWebGpu(navigator as GpuNavigator).then((yes) => {
    webgpu = yes
  })

  let sent = false
  const send = () => {
    // `?internal=1` in another tab silences this one too, like `dropInternalEvents`.
    if (sent || isInternalBrowser(storage)) return
    const report = buildReport({ version, touch, cores: navigator.hardwareConcurrency ?? null, gpu, webgpu }, errors, contextLost, levels.values())
    if (!report) return
    sent = true
    try {
      navigator.sendBeacon?.(TELEMETRY_ENDPOINT, new Blob([JSON.stringify(report)], { type: 'application/json' }))
    } catch {
      // Telemetry never disturbs the game.
    }
  }
  // Phones often never fire `pagehide` when the app is swiped away: hiding the tab is the last reliable moment.
  window.addEventListener('pagehide', send)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') send()
  })
}
