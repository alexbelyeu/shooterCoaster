import { Children, createContext, isValidElement, useContext, useLayoutEffect, useReducer, useRef, type ReactElement, type ReactNode } from 'react'

/** What a direct child of `AnimatePresence` reads: whether it is still wanted, and what to call once its exit is done. */
export interface Presence {
  isPresent: boolean
  safeToRemove?: () => void
}

/** Null outside any `AnimatePresence`: always present. */
export const PresenceContext = createContext<Presence | null>(null)
const PRESENT: Presence = { isPresent: true }
export const usePresence = (): Presence => useContext(PresenceContext) ?? PRESENT

type Keyed = Pick<ReactElement, 'key'>
const without = <T extends Keyed>(list: readonly T[], drop: readonly Keyed[]) => list.filter((a) => !drop.some((b) => a.key === b.key))

/** What to draw: the wanted children, each leaving one (drawn last time, not wanted now) held in its place; with `wait`, only the leaving ones until they are gone. */
export function withLeaving<T extends Keyed>(wanted: readonly T[], drawn: readonly T[], wait: boolean): T[] {
  const leaving = without(drawn, wanted)
  if (wait && leaving.length) return leaving
  const list = [...wanted]
  for (const child of leaving) list.splice(drawn.indexOf(child), 0, child)
  return list
}

/**
 * Keeps a child that goes away mounted until its exit is done (`Animated`'s `exit`), as framer-motion's component of the same name did (#2462).
 * Children need keys. Those leaving together go together, once the last is done. `wait`: the next child enters after that.
 */
export function AnimatePresence({ children, wait = false }: { children: ReactNode; wait?: boolean }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const wanted = Children.toArray(children).filter(isValidElement)
  const last = useRef({ wanted, drawn: wanted, gone: new Set<string | null>() }).current
  const drawn = withLeaving(wanted, last.drawn, wait)

  useLayoutEffect(() => {
    last.wanted = wanted
    last.drawn = drawn
    for (const child of wanted) last.gone.delete(child.key)
  })

  const remove = (key: string | null) => {
    const leaving = without(last.drawn, last.wanted)
    if (!leaving.some((child) => child.key === key)) return
    last.gone.add(key)
    if (!leaving.every((child) => last.gone.has(child.key))) return
    last.gone.clear()
    last.drawn = last.wanted
    redraw()
  }

  return drawn.map((child) => {
    const isPresent = wanted.includes(child)
    return (
      <PresenceContext.Provider key={child.key} value={{ isPresent, safeToRemove: isPresent ? undefined : () => remove(child.key) }}>
        {child}
      </PresenceContext.Provider>
    )
  })
}
