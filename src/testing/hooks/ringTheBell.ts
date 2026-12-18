/** Ring the Bell (#1368, `biomes/themePark/ringTheBell.ts`): the striker pad and the shells. */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { e2eStriker } from '../e2eState'
import { _aim, onScreenNDC, probe } from './shared'
import { defineHook } from './defineHook'

/** `biomes/themePark/ringTheBell.ts`'s, spelled out: importing them would pull that module into a shared chunk (#1682;
 * `ringTheBell.test.ts` pins them equal). */
const STRIKER_PAD_ID = 'striker-pad'
const SHELL_ID_PREFIX = 'bell-shell-'
const RING_NOTCHES = 20

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 1's High Striker: null unless mounted (the day ride); the puck, the bell, its shells, and what is on screen now. */
    striker: () => E2EStriker | null
    /** Hit the striker's pad through processHit (no accuracy counted) until the bell rings; false when the pad isn't up (outside its window, or rung). */
    ringBell: () => boolean
    /** Hit a shell in flight through processHit, as a bullet would; false when none is up. */
    shootShell: () => boolean
  }
}

export interface E2EStriker {
  /** The puck's height in notches now, and the notches that ring the bell; the level time it rang, or null. */
  notches: number
  ringAt: number
  rungAt: number | null
  /** Shells launched, shot, burst unshot at their apex, in flight now; fizzled: launches the bell wasn't rung for. */
  launched: number
  shot: number
  burst: number
  live: number
  fizzled: number
  /** Whether the pad is a target now and in the view; shells in flight in the view. */
  padOnScreen: boolean
  shellsOnScreen: number
}

function readStriker(): E2EStriker | null {
  const s = e2eStriker
  if (!s.mounted) return null
  let padOnScreen = false
  let shellsOnScreen = 0
  for (const t of getCollisionTargets()) {
    if (t.id !== STRIKER_PAD_ID && !t.id.startsWith(SHELL_ID_PREFIX)) continue
    if (!probe.camera || !onScreenNDC(t, probe.camera, _aim)) continue
    if (t.id === STRIKER_PAD_ID) padOnScreen = true
    else shellsOnScreen += 1
  }
  const { notches, ringAt, rungAt, launched, shot, burst, live, fizzled } = s
  return { notches, ringAt, rungAt, launched, shot, burst, live, fizzled, padOnScreen, shellsOnScreen }
}

export default defineHook({
  install: () => ({
    striker: readStriker,
    ringBell: () => {
      for (let i = 0; i <= RING_NOTCHES; i++) {
        const pad = getCollisionTargets().find((t) => t.id === STRIKER_PAD_ID)
        if (!pad) return i > 0 // the ringing hit takes the pad down
        processHit(pad, false)
      }
      return false
    },
    shootShell: () => {
      const shell = getCollisionTargets().find((t) => t.id.startsWith(SHELL_ID_PREFIX))
      if (shell) processHit(shell)
      return !!shell
    },
  }),
})
