import { createElement, useLayoutEffect, useRef, type ButtonHTMLAttributes } from 'react'
import { PresenceContext, usePresence } from 'framer-motion'

/** framer-motion's named curves, so the timings read as they did under it. */
const EASE = {
  easeIn: 'cubic-bezier(.42,0,1,1)',
  easeOut: 'cubic-bezier(0,0,.58,1)',
  easeInOut: 'cubic-bezier(.42,0,.58,1)',
}

export interface Timing {
  /** Seconds. */
  duration: number
  delay?: number
  ease?: keyof typeof EASE
}

export interface AnimatedProps extends ButtonHTMLAttributes<HTMLElement> {
  as?: 'div' | 'h1' | 'span' | 'button' | 'p'
  /** Where it enters from, as it mounts. Left out or false: it starts at `to`, unanimated. */
  from?: Keyframe | false
  /** Where it rests. A new value animates there from wherever it is. */
  to?: Keyframe
  /** Under `AnimatePresence`: where it leaves to. It stays mounted until it gets there. */
  exit?: Keyframe
  /** The timing to `to` (eased in-out when `ease` is left out). Left out: it jumps. */
  enter?: Timing
  /** The timing to `exit`; `enter`'s when left out. */
  leave?: Timing
}

/** Longest a leaving element holds its presence past its exit's own end, should the exit never report done. */
const EXIT_FALLBACK_MS = 500

/**
 * An element whose enter, rest and exit run on the Web Animations API (#2213): framer-motion's animation features were
 * ~18 KB gz of JS for these fades and slides. It reads `AnimatePresence`'s presence itself, and hides its subtree
 * from it, so the presence waits on its exit alone.
 */
export default function Animated({ as = 'div', from, to, exit, enter, leave = enter, children, ...props }: AnimatedProps) {
  const ref = useRef<HTMLElement>(null)
  const playing = useRef<Animation | null>(null)
  const mounted = useRef(false)
  const [isPresent, safeToRemove] = usePresence(exit !== undefined)
  const target = isPresent ? to : exit
  const targetKey = JSON.stringify(target)

  useLayoutEffect(() => {
    const el = ref.current
    const start = mounted.current ? undefined : from
    mounted.current = true
    if (!el || !target) {
      if (!isPresent) safeToRemove?.()
      return
    }
    const timing = isPresent ? enter : leave
    const ms = timing && start !== false ? timing.duration * 1000 : 0
    const delay = ms ? (timing?.delay ?? 0) * 1000 : 0
    const now = getComputedStyle(el)
    const first = start || Object.fromEntries(Object.keys(target).map((k) => [k, now.getPropertyValue(kebab(k))]))
    // Cancelling drops the previous animation's `fill` styles: commit them first, so keys this one doesn't animate
    // (a popup's translate, when `exit` is only opacity) stay where they were.
    commitAndCancel(playing.current)
    const animation = el.animate([first, target], { duration: ms, delay, easing: EASE[timing?.ease ?? 'easeInOut'], fill: 'both' })
    playing.current = animation
    if (isPresent || !safeToRemove) return
    let left = false
    const done = () => {
      if (!left) safeToRemove()
      left = true
    }
    animation.finished.then(done, () => {})
    const fallback = setTimeout(done, ms + delay + EXIT_FALLBACK_MS)
    return () => clearTimeout(fallback)
    // `targetKey` stands for `target`: a new object of the same values is the same rest.
  }, [targetKey, isPresent])

  return createElement(as, { ...props, ref }, <PresenceContext.Provider value={null}>{children}</PresenceContext.Provider>)
}

function commitAndCancel(animation: Animation | null) {
  if (!animation) return
  try {
    animation.commitStyles()
  } catch {
    // Not rendered (display:none): there are no styles to hold.
  }
  animation.cancel()
}

function kebab(prop: string): string {
  return prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
}
