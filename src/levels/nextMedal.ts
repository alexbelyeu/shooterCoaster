/** The medal a three-star rider goes for next (#2626). Pure, and imported only by the lazy results screen, like the medal table. */
import type { TurnedRide } from '@/levels/environments/nightPreset'
import { HIDDEN_GOLD_ID, featMet, levelMedals, type Medal, type MedalRun } from './medals'

/** What the run got of what the medal wants, and what both are counted in; nothing got when it can't be measured. */
type Tally = [got: number, wanted: number, unit?: string]

function tally({ feat, unit }: Medal, run: MedalRun): Tally {
  switch (feat.kind) {
    case 'setPiece':
      return [run.feats.filter((word) => word === feat.word).length, feat.count, unit]
    case 'boss':
      return run.bossSeconds === null ? [0, 1] : [feat.seconds, run.bossSeconds, 'second']
    case 'combo':
      return [run.bestCombo, feat.count, 'hit']
    case 'frenzyClean':
      return [run.frenzyHits, run.frenzyShots || 1, 'shot']
    case 'accuracy': {
      const wanted = (feat.percent * run.shotsFired) / 100
      if (run.shotsFired >= feat.minShots) return [run.hits, wanted, 'hit']
      // Short on shots and aim both: no one number says how near it was.
      return run.hits < wanted ? [0, 1] : [run.shotsFired, feat.minShots, 'shot']
    }
    case 'cleanRoute':
      return run.route === 'hard' ? [1, 1 + run.bystandersHit, unit] : [0, 1]
  }
}

/** The nearest medal neither `saved` nor won by this run, ties in the level's order; a `turned`-over ride has no golden target (#1304), so that line says when to look. */
export function nextMedalLine(levelId: string, run: MedalRun | null, saved: readonly string[], turned?: Pick<TurnedRide, 'to'>): string | null {
  let line: string | null = null
  let nearest = -1
  if (run)
    for (const medal of levelMedals(levelId)) {
      if (saved.includes(medal.id) || featMet(medal.feat, run)) continue
      const [got, wanted, unit] = tally(medal, run)
      if (got / wanted <= nearest) continue
      nearest = got / wanted
      const short = Math.ceil(wanted - got)
      line = got
        ? `${medal.name} went begging by ${short} ${unit}${short > 1 ? 's' : ''}`
        : `Still up for grabs: ${medal.name}. ${medal.line}${turned && medal.id === HIDDEN_GOLD_ID ? ` by ${turned.to === 'night' ? 'day' : 'night'}` : ''}.`
    }
  return line
}
