import { useEffect, useRef, useState } from 'react'
import type { KillCam } from '@/store/useGameStore'
import { playbackFrame } from '@/canvas/killCam'
import { clipFile, clipType, recordClip } from '@/ui/bossClip'
import type { ScoreCardRun } from '@/ui/scoreCard'
import { downloadBlob } from '@/ui/scoreCardImage'
import { canShareFile, exclusive, nativeShare, sharePayload, type ShareMethod } from '@/ui/share'
import { touchFirst } from '@/ui/touchFirst'

interface Props {
  clip: KillCam
  still: boolean
  /** The run on the clip; null where the build shares nothing. */
  card: ScoreCardRun | null
  onShared: (method: ShareMethod) => void
}

/**
 * The kill-cam print on the results (#1309): the boss's defeat at half speed on a loop, its last frame held a moment;
 * with reduced motion, the frame the boss fell on. A frame freed by the next run (its canvas zeroed) ends the loop.
 * Its caption is the plate that sends it (#2692), where the browser can record.
 */
export default function ResultsKillCam({ clip, still, card, onShared }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [type] = useState(clipType)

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
      <figcaption>
        {card && type ? <ClipPlate clip={clip} card={card} type={type} onShared={onShared} /> : still ? 'The final shot' : 'The final shot, slowed'}
      </figcaption>
    </figure>
  )
}

/**
 * Makes the clip, then saves it. A phone's share sheet opens only on a fresh tap, and the clip takes longer to make than
 * a tap stays fresh, so there the plate asks for a second one. Leaving the results or the tab stops the making.
 */
function ClipPlate({ clip, card, type, onShared }: Pick<Props, 'clip' | 'onShared'> & { card: ScoreCardRun; type: string }) {
  const [state, setState] = useState<'making' | 'failed' | null>(null)
  const [sheet] = useState(() => touchFirst() && canShareFile(navigator, clipFile([], type, card)))
  const file = useRef<File | null>(null)
  const making = useRef<AbortController | null>(null)
  const busy = useRef(false)

  useEffect(() => {
    const stop = () => making.current?.abort()
    const onHide = () => document.hidden && stop()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      stop()
    }
  }, [])

  async function send() {
    if (!file.current) {
      setState('making')
      making.current = new AbortController()
      const { signal } = making.current
      try {
        file.current = await recordClip(clip, card, type, signal)
      } catch {
        return setState('failed')
      }
      setState(null)
      if (!file.current || sheet) return
    } else if (sheet) {
      const outcome = await nativeShare(navigator, { ...sharePayload(card, 'clip_native'), files: [file.current] })
      if (outcome === 'shared') onShared('clip_native')
      if (outcome !== 'failed') return
    }
    downloadBlob(file.current, file.current.name)
    onShared('clip_download')
  }

  return (
    <button className="fair-plate results-clip" aria-live="polite" aria-busy={state === 'making'} onClick={() => void exclusive(busy, send)}>
      {state === 'making' ? 'Making it…' : state ? "Couldn't film it" : !sheet ? 'Save clip' : file.current ? 'Send it now' : 'Send clip'}
    </button>
  )
}
