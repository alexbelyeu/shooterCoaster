import { lazy, Suspense, useRef, useLayoutEffect, useState } from 'react'
import { getPointerState, hasCursor, subscribePointer, type PointerKind } from '@/input/pointerInput'
import { useGameStore } from '@/store/useGameStore'
import { isInRun } from '@/store/startPhase'
import { useSettingsStore } from '@/store/useSettingsStore'
import { touchFirst } from '@/ui/touchFirst'
import ReticleMarks from './ReticleMarks'
import { TOUCH_OFFSET_PX, placeReticle, reticleScale } from './reticleDom'
import { loadLevelScene } from '@/canvas/loadLevelScene'

/** The crosswind's windsock (#1398) rides in the level core; a failed fetch (`SceneManager` handles it) just leaves the ring without one. */
const WindsockTick = lazy(() =>
  loadLevelScene().then((core) => ({ default: core.WindsockTick }), () => ({ default: () => null })),
)

/**
 * SVG shooter reticle that follows the active pointer with fire-feedback animation.
 * On touch the reticle is larger and floats above the finger, with a short
 * tether down to the true aim point (the finger), so it stays visible.
 * On a phone's menus there is none until a mouse or a gamepad moves (#3020): a finger has no cursor to stand in for.
 */
export default function Crosshair() {
  const ref = useRef<SVGSVGElement>(null)
  const [firing, setFiring] = useState(() => getPointerState().down)
  const [kind, setKind] = useState<PointerKind>(() => getPointerState().kind)
  const [cursor, setCursor] = useState(hasCursor)
  const shown = useGameStore((s) => s.phase !== 'title' && s.phase !== 'levelSelect') || cursor || !touchFirst()
  const large = useSettingsStore((s) => s.largeCrosshair)
  const together = useGameStore((s) => s.runMode.mode === 'together' && isInRun(s.phase))
  const scale = reticleScale(kind, large)

  // Follow the active pointer (transform only, no layout reflow).
  useLayoutEffect(() => {
    return subscribePointer((p, type) => {
      if (ref.current) placeReticle(ref.current, p.x, p.y, p.kind, reticleScale(p.kind, useSettingsStore.getState().largeCrosshair))
      setKind(p.kind)
      setCursor(hasCursor())
      if (type === 'down') setFiring(true)
      else if (type === 'up') setFiring(false)
    })
  }, [])

  // Before the paint: a passive effect lets a frame show it mid-screen at normal size (#2965).
  useLayoutEffect(() => {
    if (!ref.current) return
    const p = getPointerState()
    placeReticle(ref.current, p.x, p.y, kind, scale)
  }, [kind, scale, shown])
  if (!shown) return null

  const fingerY = 24 + TOUCH_OFFSET_PX / scale

  const ringR = firing ? 15 : 18
  const opacity = firing ? 1 : 0.85

  return (
    <svg
      ref={ref}
      className={together ? 'crosshair-svg crosshair-first' : 'crosshair-svg'}
      width="48"
      height="48"
      viewBox="0 0 48 48"
      style={{ opacity, overflow: 'visible' }}
    >
      {/* Touch: tether from the reticle down to the finger (the real aim point) */}
      {kind === 'touch' && (
        <g opacity={firing ? 0.9 : 0.55}>
          <line
            x1="24" y1={24 + ringR + 2} x2="24" y2={fingerY - 7}
            stroke="white" strokeWidth="1.2" strokeDasharray="2 2" strokeLinecap="round"
          />
          <circle cx="24" cy={fingerY} r="6" fill="none" stroke="rgba(255, 100, 100, 0.8)" strokeWidth="1.2" />
        </g>
      )}

      <ReticleMarks firing={firing} player={0}>
        {/* The crosswind's windsock tick (#1398), only on a level with gusts */}
        <Suspense fallback={null}>
          <WindsockTick />
        </Suspense>
      </ReticleMarks>
    </svg>
  )
}
