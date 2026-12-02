import { useEffect, useRef } from 'react'
import type { KillCam } from '@/store/useGameStore'
import { playbackFrame } from '@/canvas/killCam'

/**
 * The kill-cam print on the results (#1309): the boss's defeat at half speed on a loop, its last frame held a moment;
 * with reduced motion, the frame the boss fell on. A frame freed by the next run (its canvas zeroed) ends the loop.
 */
export default function ResultsKillCam({ clip, still }: { clip: KillCam; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const context = ref.current?.getContext('2d', { alpha: false })
    if (!context) return
    let shown = -1
    const draw = (i: number) => {
      const frame = clip.frames[i]
      if (!frame?.width) return false
      if (i !== shown) context.drawImage(frame, 0, 0)
      shown = i
      return true
    }
    if (still) {
      draw(clip.killIndex)
      return
    }
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      if (draw(playbackFrame(clip.stamps, (now - start) / 1000))) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [clip, still])

  return (
    <figure className="results-print results-killcam">
      <canvas ref={ref} width={clip.width} height={clip.height} role="img" aria-label={`${clip.boss} going down, replayed`} />
      <figcaption>{still ? 'The final shot' : 'The final shot, slowed'}</figcaption>
    </figure>
  )
}
