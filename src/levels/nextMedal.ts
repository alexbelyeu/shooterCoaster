/** The medal a three-star rider goes for next (#2626). Pure, and imported only by the lazy results screen, like the medal table. */
import { HIDDEN_GOLD_ID, featMet, levelMedals, type Medal, type MedalRun } from './medals'

/** `near`: 0 (nothing to measure) to just under 1; `short`: how many `unit`s the run missed by. */
interface Miss {
  near: number
  short: number
  unit: string
}

const UNMEASURED: Miss = { near: 0, short: 0, unit: '' }

function missOf({ feat, unit = '' }: Medal, run: MedalRun): Miss {
  switch (feat.kind) {
    case 'setPiece': {
      const done = run.feats.filter((word) => word === feat.word).length
      return { near: done / feat.count, short: feat.count - done, unit }
    }
    case 'boss':
      if (run.bossSeconds === null) return UNMEASURED
      return { near: feat.seconds / run.bossSeconds, short: Math.ceil(run.bossSeconds - feat.seconds), unit: 'second' }
    case 'combo':
      return { near: run.bestCombo / feat.count, short: feat.count - run.bestCombo, unit: 'hit' }
    case 'frenzyClean':
      if (run.frenzyShots === 0) return UNMEASURED
      return { near: run.frenzyHits / run.frenzyShots, short: run.frenzyShots - run.frenzyHits, unit: 'shot' }
    case 'accuracy': {
      const wanted = feat.percent * run.shotsFired
      const landed = run.hits * 100
      if (run.shotsFired >= feat.minShots) return { near: landed / wanted, short: Math.ceil((wanted - landed) / 100), unit: 'hit' }
      // Short on shots and aim both: no one number says how near it was.
      return landed >= wanted ? { near: run.shotsFired / feat.minShots, short: feat.minShots - run.shotsFired, unit: 'shot' } : UNMEASURED
    }
    case 'cleanRoute':
      return run.route === 'hard' ? { near: 1 / (1 + run.bystandersHit), short: run.bystandersHit, unit } : UNMEASURED
  }
}

/** The nearest medal neither `saved` nor won by this run, ties in the level's order; a `night` ride has no golden target (#1304), so that line says when to look. */
export function nextMedalLine(levelId: string, run: MedalRun | null, saved: readonly string[], night: boolean): string | null {
  if (!run) return null
  let next: { medal: Medal; miss: Miss } | null = null
  for (const medal of levelMedals(levelId)) {
    if (saved.includes(medal.id) || featMet(medal.feat, run)) continue
    const miss = missOf(medal, run)
    if (!next || miss.near > next.miss.near) next = { medal, miss }
  }
  if (!next) return null
  const { medal, miss } = next
  if (miss.near > 0) return `${medal.name} went begging by ${miss.short} ${miss.unit}${miss.short === 1 ? '' : 's'}`
  return `Still up for grabs: ${medal.name}. ${medal.line}${night && medal.id === HIDDEN_GOLD_ID ? ' by day' : ''}.`
}
