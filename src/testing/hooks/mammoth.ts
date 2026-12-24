/** The Mammoth in the Glacier (#1383, `biomes/arctic/mammoth.ts`). */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import type { E2EMammothState } from '../e2eState'
import { _aim, _fwd, _v, onScreenNDC, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 4's mammoth: null unless mounted; its block's hits, when it burst free, whether it is running, snowmen flung, the block on screen now. */
    mammoth: () => E2EMammoth | null
    /** Hit the block through processHit (no accuracy counted) up to `hits` times, stopping when it bursts; the hits landed (0 when it isn't up: outside its window, or burst). */
    crackMammoth: (hits: number) => number
  }
}

/** `ICE_BLOCK_ID` of `biomes/arctic/mammoth.ts`, spelled out: importing it would pull that module into a shared chunk (`mammoth.test.ts` pins them equal). */
const ICE_BLOCK_ID = 'mammoth-ice'

/** The middle of its body over its feet, model units. */
const MID_Y = 34

export interface E2EMammoth {
  hits: number
  freedAt: number | null
  running: boolean
  flung: number
  blockOnScreen: boolean
  /** Whether the mammoth's body is in the view now (the frustum; terrain may still hide it). */
  onScreen: boolean
}

function readMammoth(): E2EMammoth | null {
  const m = (window as unknown as { __scMammoth?: E2EMammothState }).__scMammoth
  if (!m) return null
  const block = getCollisionTargets().find((t) => t.id === ICE_BLOCK_ID)
  const blockOnScreen = !!block && !!probe.camera && onScreenNDC(block, probe.camera, _aim)
  let onScreen = false
  if (probe.camera) {
    probe.camera.getWorldDirection(_fwd)
    _aim.copy(m.root.current!.position)
    _aim.y += MID_Y * m.run.pose.scale
    if (_v.copy(_aim).sub(probe.camera.position).dot(_fwd) > 0) {
      _aim.project(probe.camera)
      onScreen = _aim.z < 1 && Math.abs(_aim.x) <= 1 && Math.abs(_aim.y) <= 1
    }
  }
  const { state, pose, flung } = m.run
  return { hits: state.hits, freedAt: state.freedAt, running: pose.running, flung, blockOnScreen, onScreen }
}

export default defineHook({
  install: () => ({
    mammoth: readMammoth,
    crackMammoth: (hits) => {
      for (let i = 0; i < hits; i++) {
        const block = getCollisionTargets().find((t) => t.id === ICE_BLOCK_ID)
        if (!block) return i // the bursting hit takes the block down
        processHit(block, false)
      }
      return hits
    },
  }),
})
