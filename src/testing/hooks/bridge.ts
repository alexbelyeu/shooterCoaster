/** Cut the rope bridge (#1417). */
import { e2eBridge } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 8's rope bridge: null unless mounted; ropes cut (two let it go), the level second it let go, riders cut loose and away. */
    bridge: () => E2EBridge | null
  }
}

export interface E2EBridge {
  cuts: number
  cutAt: number | null
  fell: number
  escaped: number
}

export default defineHook({
  install: () => ({
    bridge: () => {
      const { mounted, cuts, cutAt, fell, escaped } = e2eBridge
      return mounted ? { cuts, cutAt, fell, escaped } : null
    },
  }),
})
