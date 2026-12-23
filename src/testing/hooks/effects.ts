/** Death effects and the biome's ambient particles. */
import { e2eDeaths, e2eParticles } from '../e2eState'
import { _v, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    // ── Death effects (issue #29) ──
    /** Death effects since mount, live now, pool meshes disposed since the page loaded, the newest one's style (enemy type, 'bossPart' or 'custom') and origin on screen, and the newest kill's style. */
    deaths: () => E2EDeaths
    // ── Ambient particles (issue #37) ──
    /** The biome particle field: mounted?, always-on and boost-only points, boost strength 0..1 now. */
    particles: () => typeof e2eParticles
  }
}

export interface E2EDeaths {
  mounted: boolean
  spawned: number
  live: number
  /** Pool meshes disposed since the page loaded. */
  disposed: number
  lastStyle: string
  /** The newest enemy kill's style, never an ambient burst's. */
  killStyle: string
  last: { x: number; y: number; onScreen: boolean } | null
}

function readDeaths(): E2EDeaths {
  const d = e2eDeaths
  let last: E2EDeaths['last'] = null
  if (d.hasLast && probe.camera) {
    _v.copy(d.last).project(probe.camera)
    const onScreen = _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1
    last = { x: ((_v.x + 1) / 2) * probe.size.width, y: ((1 - _v.y) / 2) * probe.size.height, onScreen }
  }
  return { mounted: d.mounted, spawned: d.spawned, live: d.live, disposed: d.disposed, lastStyle: d.lastStyle, killStyle: d.killStyle, last }
}

export default defineHook({
  install: () => ({
    deaths: readDeaths,
    particles: () => ({ ...e2eParticles }),
  }),
})
