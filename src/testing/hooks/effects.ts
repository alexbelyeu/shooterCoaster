/** Death effects and the biome's ambient particles. */
import {
  BOSS_PART_DEATH_STYLE,
  FREEZE_DEATH_LAYERS,
  ICE_SHATTER_DEATH_STYLE,
  DEATH_STYLES,
  GOLDEN_BALLOON_DEATH_STYLE,
  GOLDEN_TARGET_DEATH_STYLE,
  JELLY_CHARGED_DEATH_STYLE,
  KRAKEN_SPLASH_DEATH_STYLE,
  unscaledDeathStyle,
  type DeathStyle,
} from '@/effects/deathStyles'
import { e2eDeaths, e2eMisses, e2eParticles } from '../e2eState'
import { _v, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    // ── Death effects (issue #29) ──
    /** Death effects since mount, live now, pool meshes disposed since the page loaded, the newest one's style (enemy type, 'bossPart' or 'custom') and origin on screen, and the newest kill's style. */
    deaths: () => E2EDeaths
    /** Missed shots' puffs since the page loaded, the newest one's point on screen and its distance from the camera (#2647). */
    misses: () => { puffs: number; last: ScreenPoint | null; distance: number }
    // ── Ambient particles (issue #37) ──
    /** The biome particle field: mounted?, always-on and boost-only points, boost strength 0..1 now. */
    particles: () => typeof e2eParticles
  }
}

type ScreenPoint = { x: number; y: number; onScreen: boolean }

export interface E2EDeaths {
  mounted: boolean
  spawned: number
  live: number
  /** Pool meshes disposed since the page loaded. */
  disposed: number
  lastStyle: string
  /** The newest enemy kill's style, never an ambient burst's. */
  killStyle: string
  last: ScreenPoint | null
}

function screenPoint(at: typeof _v): ScreenPoint | null {
  if (!probe.camera) return null
  _v.copy(at).project(probe.camera)
  const onScreen = _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1
  return { x: ((_v.x + 1) / 2) * probe.size.width, y: ((1 - _v.y) / 2) * probe.size.height, onScreen }
}

/** A burst's enemy type, or what else it is; '' before the first. */
function styleName(scaled: DeathStyle | null): string {
  if (!scaled) return ''
  const style = unscaledDeathStyle(scaled)
  for (const [type, s] of Object.entries(DEATH_STYLES)) if (s === style) return type
  if (style === GOLDEN_BALLOON_DEATH_STYLE) return 'goldenBalloon'
  if (style === GOLDEN_TARGET_DEATH_STYLE) return 'goldenTarget'
  if (style === JELLY_CHARGED_DEATH_STYLE) return 'jellyCharged'
  if (style.name) return style.name
  // Flash Freeze (#1381): a kill's frost puff (its type's style, frost layers) and a statue's shatter.
  if (style.layers === FREEZE_DEATH_LAYERS) return 'frost'
  if (style === ICE_SHATTER_DEATH_STYLE) return 'iceShatter'
  return style === BOSS_PART_DEATH_STYLE || style === KRAKEN_SPLASH_DEATH_STYLE ? 'bossPart' : 'custom'
}

function readDeaths(): E2EDeaths {
  const d = e2eDeaths
  const last = d.hasLast ? screenPoint(d.last) : null
  return { mounted: d.mounted, spawned: d.spawned, live: d.live, disposed: d.disposed, lastStyle: styleName(d.lastStyle), killStyle: styleName(d.killStyle), last }
}

export default defineHook({
  install: () => ({
    deaths: readDeaths,
    misses: () => ({
      puffs: e2eMisses.puffs,
      last: e2eMisses.puffs > 0 ? screenPoint(e2eMisses.last) : null,
      distance: probe.camera ? e2eMisses.last.distanceTo(probe.camera.position) : 0,
    }),
    particles: () => ({ ...e2eParticles }),
  }),
})
