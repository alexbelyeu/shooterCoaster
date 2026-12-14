/**
 * A once-played timeline's ending slowed to a stop (#1532, docs/audio/SCORE-FORMAT.md "Articulations and channel
 * effects"): `tapestop=<beats>` on a `play` or `sting` line, the reels braking to a halt, and `windown=<beats>`, a
 * music box's spring running out. Over the last `beats` the playback speed falls; the notes' spacing stretches by it
 * and their pitch falls with it, as a tape's or a cylinder's does. A tape stop takes the whole band with it, the drums
 * fading as it brakes; a wind-down is the melodic voices' own mechanism, and the drums (a heartbeat, a drip) keep time. The timeline keeps its length, so the sting still
 * ends on its bar line: what the slowed tape never reaches is not played. Pure, at compile time; the synth reads the
 * pitch from `ScoreEvent.w`.
 */
import type { ScoreEvent, Timeline } from './score'

export type StopKind = 'tapestop' | 'windown'

export interface StopSpec {
  kind: StopKind
  beats: number
}

interface Curve {
  /** Playback speed at `u`, the fraction of the window's real time gone (1 at its start). */
  speed: (u: number) => number
  /** Score time played by `u`, as a fraction of the window (the speed's integral). */
  played: (u: number) => number
  /** Whether the drum hits in the window brake with it (stretched, fading with the speed) or keep their time. */
  drums: boolean
}

/**
 * A tape stop brakes evenly to a halt: half the window's score is played. A wind-down eases off (slow at first, as a
 * spring's tension goes) to half speed, an octave down, and plays five sixths of it.
 */
export const STOP_CURVES: Record<StopKind, Curve> = {
  tapestop: { speed: (u) => 1 - u, played: (u) => u - (u * u) / 2, drums: true },
  windown: { speed: (u) => 1 - (u * u) / 2, played: (u) => u - (u * u * u) / 6, drums: false },
}

/** A note starting slower than this is below hearing as pitch (a tape stop's last instant): it isn't played. */
export const MIN_SPEED = 0.12

/** The real-time fraction of the window at which `curve` has played `p` of it (`p` under `curve.played(1)`). */
function realAt(curve: Curve, p: number): number {
  if (p <= 0) return 0
  let lo = 0, hi = 1
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2
    if (curve.played(mid) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/**
 * `tl` with its last `spec.beats` beats (at its last section's tempo, at most the whole timeline) slowed to a stop.
 * Melodic events in the window get `w`: their pitch ratio at their start and their end. Drum hits keep their pitch:
 * under a tape stop they fade with the speed instead, under a wind-down they are left alone.
 */
export function applyStop(tl: Timeline, spec: StopSpec, isDrum: (voice: number) => boolean): Timeline {
  const last = tl.sections[tl.sections.length - 1]
  if (!last || spec.beats <= 0) return tl
  const curve = STOP_CURVES[spec.kind]
  const win = Math.min(tl.dur, (spec.beats * 60) / last.tempo)
  const t0 = tl.dur - win
  const reach = curve.played(1)
  const events: ScoreEvent[] = []
  for (const ev of tl.events) {
    const p = (ev.t - t0) / win
    const drum = isDrum(ev.v)
    if (p < 0 || (drum && !curve.drums)) {
      events.push(ev)
      continue
    }
    if (p >= reach) continue
    const u0 = realAt(curve, p)
    const v0 = curve.speed(u0)
    if (v0 < MIN_SPEED) continue
    const u1 = ev.d / win + p >= reach ? 1 : realAt(curve, p + ev.d / win)
    const out: ScoreEvent = { ...ev, t: t0 + u0 * win, d: Math.max(0.02, (u1 - u0) * win) }
    if (drum) out.vel = ev.vel * v0
    else out.w = [v0, Math.max(MIN_SPEED, curve.speed(u1))]
    events.push(out)
  }
  // Stretched notes can now land after drum hits that kept their time; the scheduler needs `t` order (compile's comparator).
  events.sort((a, b) => a.t - b.t || a.v - b.v)
  return { ...tl, events }
}
