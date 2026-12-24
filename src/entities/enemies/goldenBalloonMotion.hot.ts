/** The golden balloon's climb and bob, pure (`GoldenBalloon.tsx`). */

/** Units a second. */
const CLIMB = 18
const BOB_SPEED = 30
/** Radians a second. */
const BOB_RATE = 3

/** Units above its spawn at game second `time`, first seen at `from`: closed form, so its path is the same at any frame rate (#2527). */
export function goldenBalloonRise(time: number, from: number): number {
  return CLIMB * (time - from) + (BOB_SPEED / BOB_RATE) * (Math.cos(BOB_RATE * from) - Math.cos(BOB_RATE * time))
}
