/** What both crosshairs (`Crosshair`, and the second player's `SecondCrosshair`, #2693) do to their SVG without a React render. */
import type { PointerKind } from '@/input/pointerInput'
import { uiScale } from '@/ui/uiScale'
import { isFeedbackHeld } from './hitFeedback'

/** On touch the reticle sits this far above the finger so it isn't hidden by it. */
export const TOUCH_OFFSET_PX = 40
const TOUCH_SCALE = 1.25
/** Settings › Comfort › Large crosshair (#1286) draws the reticle this much bigger on every pointer. */
const LARGE_CROSSHAIR_SCALE = 1.6

export function reticleScale(kind: PointerKind, large: boolean): number {
  return (kind === 'touch' ? TOUCH_SCALE : 1) * (large ? LARGE_CROSSHAIR_SCALE : 1)
}

/** Restart the hitmarker CSS animation in the given colour. */
export function flashHitmarker(el: SVGGElement | null, kind: 'is-hit' | 'is-kill') {
  if (!el) return
  el.classList.remove('is-hit', 'is-kill', 'is-hold')
  // Force a style flush so re-adding the class restarts the animation.
  void el.getBoundingClientRect()
  el.classList.add(kind)
  if (isFeedbackHeld()) el.classList.add('is-hold')
}

export function placeReticle(el: SVGSVGElement, x: number, y: number, kind: PointerKind, scale: number) {
  const lift = kind === 'touch' ? TOUCH_OFFSET_PX : 0
  const half = 24 * uiScale()
  el.style.transform = `translate(${x - half}px, ${y - half - lift}px) scale(${scale})`
}
