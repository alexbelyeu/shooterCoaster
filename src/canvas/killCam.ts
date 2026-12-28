/**
 * The kill-cam (#1309): the boss's defeat kept as a flipbook of the game's own frames and replayed at half speed on
 * the results. Pure rules here (sizes, the clip's window, the playback frame); the capture is `KillCam.tsx`, the card
 * `ui/screens/ResultsKillCam.tsx`.
 */
import type { KillCamRing } from './killCam.hot'

export const KILLCAM = {
  /** Seconds kept before the boss falls, and after. */
  beforeS: 1,
  afterS: 1,
  /** Playback speed on the results. */
  speed: 0.5,
  /** Seconds the last frame holds before the loop starts over. */
  holdS: 0.6,
} as const

/** Frames 4:3, the on-ride print's shape. Phones and the low tier keep fewer, smaller ones (~3 MB against ~14 MB). */
const FULL = { width: 280, height: 210, fps: 30 }
const LEAN = { width: 200, height: 150, fps: 15 }

export interface KillCamSize {
  width: number
  height: number
  fps: number
}

export function killCamSize(lean: boolean): KillCamSize {
  return lean ? LEAN : FULL
}

/** Slots for the whole window at the size's rate, with two to spare for frames that come a little early. */
export function ringCapacity(size: KillCamSize): number {
  return Math.ceil(size.fps * (KILLCAM.beforeS + KILLCAM.afterS)) + 2
}

export function createRing(capacity: number): KillCamRing {
  return { stamps: new Float64Array(capacity), head: 0, count: 0, killAt: -1 }
}

/** The middle of a `width` x `height` frame at the clip's 4:3, as the source rectangle `drawImage` copies. */
export function cropRect(width: number, height: number, aspect: number, out: { sx: number; sy: number; sw: number; sh: number }) {
  const sw = Math.min(width, height * aspect)
  const sh = Math.min(height, width / aspect)
  out.sx = (width - sw) / 2
  out.sy = (height - sh) / 2
  out.sw = sw
  out.sh = sh
  return out
}

export interface ClipPlan {
  /** Ring slots in play order, oldest first, inside the window round the kill. */
  slots: number[]
  /** Each frame's time from the first, in seconds. */
  stamps: number[]
  /** The first frame drawn once the boss was down (the reduced-motion still). */
  killIndex: number
}

/** The ring's frames from `beforeS` before the kill to `afterS` after it, oldest first; null with none or no kill. */
export function planClip(ring: KillCamRing): ClipPlan | null {
  if (ring.killAt < 0 || ring.count === 0) return null
  const cap = ring.stamps.length
  const slots: number[] = []
  for (let i = 0; i < ring.count; i++) {
    const slot = (ring.head - ring.count + i + cap) % cap
    const at = ring.stamps[slot] - ring.killAt
    if (at >= -KILLCAM.beforeS && at <= KILLCAM.afterS) slots.push(slot)
  }
  if (!slots.length) return null
  const first = ring.stamps[slots[0]]
  const stamps = slots.map((slot) => ring.stamps[slot] - first)
  const kill = slots.findIndex((slot) => ring.stamps[slot] >= ring.killAt)
  return { slots, stamps, killIndex: kill < 0 ? slots.length - 1 : kill }
}

/** The frame to show `t` seconds into the loop: the clip at `speed`, then its last frame held `hold` seconds. */
export function playbackFrame(stamps: readonly number[], t: number, speed: number = KILLCAM.speed, hold: number = KILLCAM.holdS): number {
  const last = stamps.length - 1
  if (last <= 0) return 0
  const loop = stamps[last] / speed + hold
  const clip = ((t % loop) + loop) % loop * speed
  let i = 0
  while (i < last && stamps[i + 1] <= clip) i++
  return i
}

/** Counters for the test hook: frames drawn into the ring, the ms they took, and the frames drawn into the last clip recorded (`ui/bossClip.ts`). */
/** Whether a picture's RGBA pixels are all black, as a canvas the graphics card lost reads back: no level's frame is. */
export function isBlank(pixels: ArrayLike<number>): boolean {
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i] || pixels[i + 1] || pixels[i + 2]) return false
  return true
}

export const killCamStats = { captures: 0, ms: 0, clipDraws: 0 }
