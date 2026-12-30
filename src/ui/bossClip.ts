import type { KillCam } from '@/store/useGameStore'
import { KILLCAM, killCamStats, playbackFrame } from '@/canvas/killCam'
import { coverCrop, scoreCardFileName, type ScoreCardRun } from '@/ui/scoreCard'
import { paintScoreCard } from '@/ui/scoreCardImage'

/** The kill-cam as a video to send (#2692): the story score card with the boss going down where its picture is. */

/** The 1080x1920 card at 720x1280, H.264 level 3.1's largest picture at 30 a second. */
const SCALE = 2 / 3
const BITS_PER_SECOND = 5e6
/** Seconds the last frame holds, so the score can be read, and the shortest clip (a run that ended inside the kill's window). */
const HOLD_S = 1.2
const MIN_S = 5
/** For a page that stalls while it records (#2827). The last `TAIL_S` hold draws `SETTLE_S` apart: the recorder drops a lone picture after a gap. */
const TAIL_S = 0.25
const SETTLE_S = 0.1
/** The longest file; past it, one drawn for `ENOUGH_S` is kept and any other recorded again, as when the recorder took `START_S` to start. */
const MAX_S = 8
const ENOUGH_S = 4.5
const START_S = 1.5
const TAKES = 3
/** The shortest file, and how long the player gets to say what a file's length is. */
const FILE_MIN_S = 4
const PLAYER_MS = 10_000

/** MP4 first, H.264 before whatever else the browser puts in one: it is what chat apps play. */
const TYPES = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm']

/** What this browser records a canvas as; undefined where it can't. */
export function clipType(): string | undefined {
  if (typeof MediaRecorder !== 'function' || !HTMLCanvasElement.prototype.captureStream) return undefined
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t))
}

export function clipSeconds(stamps: readonly number[]): number {
  return Math.max(MIN_S, stamps[stamps.length - 1] / KILLCAM.speed + HOLD_S)
}

/**
 * What to do `t` seconds after the recorder said it started. Its file began up to `lead` seconds before, at its first
 * picture, and ends at its last one, not when it is stopped.
 */
export function recordStep(t: number, lead: number, tailAt: number, drawnAt: number, seconds: number): 'draw' | 'stop' | 'again' {
  if (lead > START_S) return 'again'
  if (t >= seconds && drawnAt - tailAt >= SETTLE_S) return 'stop'
  if (lead + t <= MAX_S) return 'draw'
  return drawnAt >= ENOUGH_S ? 'stop' : 'again'
}

/** Whether a take's file is a clip to send. Its own length, not the take's: on a slow page the pictures drawn reach the recorder late or never (#3069: 0.3 s). */
export function wholeClip(fileSeconds: number): boolean {
  return fileSeconds >= FILE_MIN_S && fileSeconds <= MAX_S
}

/** The length of a video as the browser plays it; 0 when it won't. */
async function playedSeconds(file: File): Promise<number> {
  const url = URL.createObjectURL(file)
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'metadata' })
  try {
    return await new Promise((resolve) => {
      video.onloadedmetadata = () => {
        if (video.duration !== Infinity) return resolve(video.duration)
        // A recorder's WebM carries no length: a seek past the end stops on it.
        video.currentTime = 1e6
      }
      video.onseeked = () => resolve(video.currentTime)
      video.onerror = () => resolve(0)
      setTimeout(() => resolve(0), PLAYER_MS)
      video.src = url
    })
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

export function inTail(t: number, seconds: number): boolean {
  return t >= seconds - TAIL_S
}

/** An empty file asks `canShare` before there is a clip. The type goes without its codecs: share sheets match it whole. */
export function clipFile(parts: Blob[], type: string, { levelId, score }: Pick<ScoreCardRun, 'levelId' | 'score'>): File {
  const container = type.split(';')[0]
  return new File(parts, scoreCardFileName(levelId, score).replace('png', container.slice(6)), { type: container })
}

/** Records in real time. Null when `signal` stopped it or the next run freed its frames; rejects when the recorder fails or no take made a whole clip. */
export async function recordClip({ frames, stamps, width: frameWidth, height: frameHeight }: KillCam, run: ScoreCardRun, type: string, signal: AbortSignal): Promise<File | null> {
  const canvas = document.createElement('canvas')
  let stream: MediaStream | undefined
  let raf = 0
  let card: ImageBitmap | undefined
  const endStream = () => stream?.getTracks().forEach((track) => track.stop())
  try {
    const { ctx, art } = await paintScoreCard(canvas, run, 'story', null, SCALE)
    // Losing the graphics card wipes the canvas and gives it back blank (#2827): the card is painted again from memory.
    let wiped = false
    canvas.addEventListener('contextlost', () => (wiped = true))
    card = await createImageBitmap(ctx.getImageData(0, 0, canvas.width, canvas.height))
    if (wiped) throw new Error('the graphics card was lost as the card was painted')
    const isLost = () => ctx.isContextLost?.() ?? false
    const paintCard = () => {
      ctx.resetTransform()
      if (card) ctx.drawImage(card, 0, 0)
      ctx.scale(SCALE, SCALE)
      ctx.imageSmoothingQuality = 'high'
    }
    paintCard()
    canvas.addEventListener('contextrestored', paintCard)
    const seconds = clipSeconds(stamps)
    const hold = seconds - stamps[stamps.length - 1] / KILLCAM.speed
    const crop = coverCrop(frameWidth, frameHeight, art)
    /** False once a frame has been freed. Drawn on every tick, the held frame too: a still canvas sends the recorder nothing. */
    const draw = (t: number) => {
      const frame = frames[playbackFrame(stamps, t, KILLCAM.speed, hold)]
      if (!frame.width) return false
      killCamStats.clipDraws++
      ctx.drawImage(frame, crop.x, crop.y, crop.width, crop.height, art.x, art.y, art.width, art.height)
      return true
    }
    killCamStats.clipDraws = 0
    if (signal.aborted) return null
    const take = () =>
      new Promise<Blob[] | 'again' | null>((resolve, reject) => {
        if (!draw(0)) return resolve(null)
        // A stream of its own: an earlier take's would open on that take's last picture.
        endStream()
        stream = canvas.captureStream(30)
        const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITS_PER_SECOND })
        const parts: Blob[] = []
        const asked = performance.now()
        let start = 0
        let tailAt = Infinity
        let drawnAt = 0
        wiped = isLost()
        const tick = () => {
          const t = (performance.now() - start) / 1000
          // A wiped canvas has sent the recorder black: once it is back, or the take has run out, record again.
          const step = !wiped ? recordStep(t, (start - asked) / 1000, tailAt, drawnAt, seconds) : isLost() && t <= MAX_S ? 'draw' : 'again'
          if (step === 'stop') return recorder.stop()
          if (step === 'again') {
            recorder.onstop = null
            recorder.stop()
            return resolve('again')
          }
          raf = requestAnimationFrame(tick)
          // Nothing drawn now would reach the recorder (not every browser has the call).
          if (isLost()) return
          if (!draw(Math.min(t, seconds - 0.001))) return resolve(null)
          drawnAt = t
          if (inTail(t, seconds)) tailAt = Math.min(tailAt, t)
        }
        recorder.onstart = () => {
          start = performance.now()
          tick()
        }
        recorder.ondataavailable = (e) => parts.push(e.data)
        recorder.onstop = () => resolve(parts)
        recorder.onerror = reject
        signal.addEventListener('abort', () => resolve(null))
        recorder.start()
      })
    for (let i = 0; i < TAKES; i++) {
      const parts = await take()
      if (parts === 'again') continue
      if (!parts) return null
      const file = clipFile(parts, type, run)
      const whole = wholeClip(await playedSeconds(file))
      if (signal.aborted) return null
      if (whole) return file
    }
    throw new Error(`no whole clip in ${TAKES} takes`)
  } finally {
    cancelAnimationFrame(raf)
    // Ending the track ends a recorder still running.
    endStream()
    canvas.width = canvas.height = 0
    card?.close()
  }
}
