/** The sluice and its falls. */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { SHRINE_MASK, SLUICE_GLYPH_ID } from '@/levels/scoring'
import { e2eLevelTime, e2eSluice } from '../e2eState'
import { _aim, framedNDC, onScreenNDC, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 8's sluice gate and shrine (#1416): null unless mounted (the day ride); the gate's hits, the sheet, the masks, and what is on screen now. */
    sluice: () => E2ESluice | null
    /** Hit the sluice gate's glyph through processHit (no accuracy counted) until it shuts; false when it isn't up (outside its window, or shut). */
    shutFalls: () => boolean
  }
}

export interface E2ESluice {
  /** The glyph's hits and the hits that shut the gate; the level time it shut, or null; how far down the sheet has run dry (0–1.08). */
  hits: number
  hitsToShut: number
  shutAt: number | null
  dryFront: number
  /** The level time the sheet is all dry and the masks may wake (`shutAt` + `DRY_S`), or null; the level timer's seconds now. */
  dryAt: number | null
  levelTime: number
  /** Whether the shrine's masks are live, how many were shot, and splashes through the curtain this run. */
  masksLive: boolean
  masksShot: number
  splashes: number
  /** Whether the glyph is a target now and in the view; whether it is framed (in the middle `FRAMED` of the view, a target yet or not, #2080); live masks in the view. */
  glyphOnScreen: boolean
  glyphFramed: boolean
  masksOnScreen: number
}

function readSluice(): E2ESluice | null {
  const s = e2eSluice
  if (!s.mounted) return null
  let glyphOnScreen = false
  let masksOnScreen = 0
  for (const t of getCollisionTargets()) {
    if (t.id !== SLUICE_GLYPH_ID && !t.id.startsWith(SHRINE_MASK.idPrefix)) continue
    if (!probe.camera || !onScreenNDC(t, probe.camera, _aim)) continue
    if (t.id === SLUICE_GLYPH_ID) glyphOnScreen = true
    else masksOnScreen += 1
  }
  const { hits, hitsToShut, shutAt, dryFront, dryAt, masksLive, masksShot, splashes } = s
  return { hits, hitsToShut, shutAt, dryFront, dryAt, levelTime: e2eLevelTime, masksLive, masksShot, splashes, glyphOnScreen, glyphFramed: framedNDC(s.glyph), masksOnScreen }
}

export default defineHook({
  install: () => ({
    sluice: readSluice,
    shutFalls: () => {
      for (let i = 0; i <= e2eSluice.hitsToShut; i++) {
        const glyph = getCollisionTargets().find((t) => t.id === SLUICE_GLYPH_ID)
        if (!glyph) return i > 0 // the shutting hit takes the glyph down
        processHit(glyph, false)
      }
      return false
    },
  }),
})
