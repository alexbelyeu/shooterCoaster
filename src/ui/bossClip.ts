import type { KillCam } from '@/store/useGameStore'
import { KILLCAM, playbackFrame } from '@/canvas/killCam'
import { coverCrop, scoreCardFileName, type ScoreCardRun } from '@/ui/scoreCard'
import { paintScoreCard } from '@/ui/scoreCardImage'

/**
 * The kill-cam as a video to send (#2692): the story score card with the boss going down where its picture is, played
 * once into the browser's own `MediaRecorder`.
 */

/** The 1080x1920 card at 720x1280, H.264 level 3.1's largest picture at 30 a second. A kill-cam frame is drawn 2.2 times its size. */
const SCALE = 2 / 3
const BITS_PER_SECOND = 5e6
/** Seconds the last frame holds, so the score can be read, and the shortest clip (a run that ended inside the kill's window). */
const HOLD_S = 1.2
const MIN_S = 5

/** MP4 first, H.264 before whatever else the browser puts in one: it is what chat apps play. */
const TYPES = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm']

/** What this browser records a canvas as; undefined where it can't. */
export function clipType(): string | undefined {
  if (typeof MediaRecorder !== 'function' || !HTMLCanvasElement.prototype.captureStream) return undefined
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t))
}

/** Seconds of video for a kill-cam's stamps. */
export function clipSeconds(stamps: readonly number[]): number {
  return Math.max(MIN_S, stamps[stamps.length - 1] / KILLCAM.speed + HOLD_S)
}

/** An empty file asks `canShare` before there is a clip. The type goes without its codecs: share sheets match it whole. */
export function clipFile(parts: Blob[], type: string, { levelId, score }: Pick<ScoreCardRun, 'levelId' | 'score'>): File {
  const container = type.split(';')[0]
  return new File(parts, scoreCardFileName(levelId, score).replace('png', container.slice(6)), { type: container })
}

/**
 * Plays the clip once, in real time, into a video file. Null when `signal` stopped it or the next run freed its frames;
 * rejects when the browser's recorder fails. Nothing it made outlives it but the file.
 */
export async function recordClip({ frames, stamps }: KillCam, run: ScoreCardRun, type: string, signal: AbortSignal): Promise<File | null> {
  const canvas = document.createElement('canvas')
  let stream: MediaStream | undefined
  let raf = 0
  try {
    const { ctx, art } = await paintScoreCard(canvas, run, 'story', null, SCALE)
    ctx.imageSmoothingQuality = 'high'
    const seconds = clipSeconds(stamps)
    const hold = seconds - stamps[stamps.length - 1] / KILLCAM.speed
    /** False once a frame has been freed. Drawn on every tick, the held frame too: a still canvas sends the recorder nothing. */
    const draw = (t: number) => {
      const frame = frames[playbackFrame(stamps, t, KILLCAM.speed, hold)]
      if (!frame.width) return false
      const { x, y, width, height } = coverCrop(frame.width, frame.height, art)
      ctx.drawImage(frame, x, y, width, height, art.x, art.y, art.width, art.height)
      return true
    }
    if (signal.aborted || !draw(0)) return null
    stream = canvas.captureStream(30)
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITS_PER_SECOND })
    const parts: Blob[] = []
    const whole = await new Promise<boolean>((resolve, reject) => {
      let start = 0
      const tick = () => {
        const t = (performance.now() - start) / 1000
        if (t >= seconds) recorder.stop()
        else if (draw(t)) raf = requestAnimationFrame(tick)
        else resolve(false)
      }
      recorder.onstart = () => {
        start = performance.now()
        tick()
      }
      recorder.ondataavailable = (e) => parts.push(e.data)
      recorder.onstop = () => resolve(true)
      recorder.onerror = reject
      signal.addEventListener('abort', () => resolve(false))
      recorder.start()
    })
    return whole ? clipFile(parts, type, run) : null
  } finally {
    cancelAnimationFrame(raf)
    // Ending the track ends a recorder still running.
    stream?.getTracks().forEach((track) => track.stop())
    canvas.width = canvas.height = 0
  }
}
