/** Combo-streak fireworks (#182). */
import { e2eFireworks } from '../e2eState'
import { _v, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** The level's firework pool (theme park only): mounted?, launches / bursts since mount, live now, the newest burst on screen. */
    fireworks: () => E2EFireworks
  }
}

export interface E2EFireworks {
  mounted: boolean
  launched: number
  bursts: number
  rocketsLive: number
  burstsLive: number
  /** Newest burst's centre in CSS px, onScreen = inside the canvas and in front of the camera. */
  lastBurst: { x: number; y: number; onScreen: boolean } | null
}

function readFireworks(): E2EFireworks {
  const f = e2eFireworks
  let lastBurst: E2EFireworks['lastBurst'] = null
  if (f.hasLast && probe.camera) {
    _v.copy(f.last).project(probe.camera)
    const onScreen = _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1
    lastBurst = { x: ((_v.x + 1) / 2) * probe.size.width, y: ((1 - _v.y) / 2) * probe.size.height, onScreen }
  }
  const { mounted, launched, bursts, rocketsLive, burstsLive } = f
  return { mounted, launched, bursts, rocketsLive, burstsLive, lastBurst }
}

export default defineHook({
  install: () => ({
    fireworks: readFireworks,
  }),
})
