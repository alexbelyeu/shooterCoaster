import { useCallback, useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { bindings } from '@/input/bindings'
import { act, padCount, secondPad, twoPads } from '@/input/gamepadInput'
import { TRIGGER_THRESHOLD, moveCursor, stickVelocity } from '@/input/gamepadMap.hot'
import { useGameStore } from '@/store/useGameStore'
import { shooter } from './hitFeedback'
import { fireFrom, pullShowstopperFrom, useHeldTrigger } from './useShooting'

/** The second player's aim, client px, and trigger (#2693); a pad aims as a mouse does. `show` is their crosshair's, told of every change. */
export const secondAim = { x: 0, y: 0, kind: 'mouse' as const, down: false, show: null as (() => void) | null }

const vel = { x: 0, y: 0 }

/**
 * Checks the pads against the ride's count (`RunMode`'s `pads`): one gone stops a ride that is on. Returns whether a stop is
 * still owed (`owed` when nothing changed): one went before the ride was on, so it stops as soon as it is.
 */
export function checkPads(owed: boolean): boolean {
  const { runMode, phase, resuming, setPhase } = useGameStore.getState()
  const pads = padCount()
  if (runMode.mode !== 'together' || pads === runMode.pads) return owed
  const lost = pads < runMode.pads
  useGameStore.setState({ runMode: { mode: 'together', pads, lost } })
  if (lost && phase === 'playing') setPhase('paused')
  return lost && phase !== 'playing' && (phase !== 'paused' || resuming)
}

/**
 * Two guns at once (#2693): the second player's gamepad, read once a frame beside the pointer's own input (`gamepadInput.ts`
 * leaves it alone), fires through the same pool on its own clock. A pad that comes unplugged stops the ride once, and the pause board says so.
 */
export default function SecondGun() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const runId = useGameStore((s) => s.runId)
  const phase = useGameStore((s) => s.phase)
  const held = useRef(false)
  const wasDown = useRef({ fire: true, showstopper: true, pause: true })
  /** A pad went before the ride was on: it stops as soon as it is. */
  const lostEarly = useRef(false)
  const fire = useCallback((auto: boolean) => fireFrom(secondAim, camera, size, auto, 1), [camera, size])
  useHeldTrigger(held, fire)

  useEffect(() => {
    shooter.kills.fill(0)
    secondAim.x = window.innerWidth * 0.35
    secondAim.y = window.innerHeight / 2
    secondAim.show?.()
  }, [runId])

  useEffect(() => {
    if (phase !== 'playing' || !lostEarly.current) return
    lostEarly.current = false
    useGameStore.getState().setPhase('paused')
  }, [phase])

  useEffect(() => {
    const onPads = () => {
      lostEarly.current = checkPads(lostEarly.current)
    }
    // One may have gone while the world was still loading.
    onPads()
    window.addEventListener('gamepadconnected', onPads)
    window.addEventListener('gamepaddisconnected', onPads)
    return () => {
      window.removeEventListener('gamepadconnected', onPads)
      window.removeEventListener('gamepaddisconnected', onPads)
    }
  }, [])

  useFrame((_, delta) => {
    const pad = secondPad()
    const was = wasDown.current
    const { phase: now, photo } = useGameStore.getState()
    const binds = bindings().pad
    const pulled = pad !== null && (pad.buttons[binds.fire]?.value ?? 0) >= TRIGGER_THRESHOLD
    const showstopper = pad?.buttons[binds.showstopper]?.pressed ?? false
    const pause = pad?.buttons[binds.pause]?.pressed ?? false

    // The only pad's pause is `gamepadInput`'s, with the rest of its menu buttons.
    if (pause && !was.pause && twoPads() && (now === 'playing' || (now === 'paused' && !photo))) act('pause')
    was.pause = pause

    if (pad && now === 'playing') {
      stickVelocity(pad.axes[2] ?? 0, pad.axes[3] ?? 0, vel)
      if (vel.x !== 0 || vel.y !== 0) {
        moveCursor(secondAim, vel, delta, window.innerWidth, window.innerHeight)
        secondAim.show?.()
      }
      if (showstopper && !was.showstopper) pullShowstopperFrom(secondAim, camera, size, 1)
    }
    was.showstopper = showstopper

    // As the pointer's: a trigger held through the countdown fires nothing until it is let go.
    const pull = pulled && !was.fire && now === 'playing'
    was.fire = pulled
    if (pull) held.current = true
    else if (!pulled || now !== 'playing') held.current = false
    if (held.current !== secondAim.down) {
      secondAim.down = held.current
      secondAim.show?.()
    }
    if (pull) fire(false)
  })

  return null
}
