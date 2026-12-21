/**
 * Medals (#879): four named feats per level, the reason to ride a 3-star level again. Each is a predicate over the
 * run's stats (`MedalRun`, read from the game store as the run ends); a campaign run's medals are saved per level
 * (`savedMedals`, `savedMedals.ts`), a daily earns none. Pure: no React, three.js or store imports. A new level adds its
 * four here: three feats, then its Hidden Gold (#1304), hitting the world's hidden golden target (`LevelRide.goldenTarget`). Only the lazy results and level select screens import it, so the table stays out of the startup JS.
 */
import type { Route } from '@/track/mechanics'

/** What a run did that medals read. */
export interface MedalRun {
  kills: number
  shotsFired: number
  hits: number
  bestCombo: number
  /** Bystanders hit this run. */
  bystandersHit: number
  route: Route
  /** Theme Park's bonus golden balloons popped. */
  goldens: number
  /** Shots fired and hits made while a FRENZY's slow-mo is on. */
  frenzyShots: number
  frenzyHits: number
  /** Game seconds from the boss's arrival to its defeat; null when it wasn't beaten. */
  bossSeconds: number | null
  /** The world's hidden golden target was hit (#1304). */
  goldenTarget: boolean
}

export type Feat =
  | { kind: 'goldens'; count: number }
  | { kind: 'boss'; seconds: number }
  | { kind: 'combo'; count: number }
  | { kind: 'frenzyClean' }
  | { kind: 'accuracy'; percent: number; minShots: number }
  /** The hard way round (a junction's switch shot) with no bystander hit. */
  | { kind: 'cleanRoute' }
  /** The world's hidden golden target hit (#1304). */
  | { kind: 'goldenTarget' }

export interface Medal {
  id: string
  name: string
  /** What to do, in the showman's voice. */
  line: string
  feat: Feat
}

export const NO_RUN: MedalRun = {
  kills: 0,
  shotsFired: 0,
  hits: 0,
  bestCombo: 0,
  bystandersHit: 0,
  route: 'easy',
  goldens: 0,
  frenzyShots: 0,
  frenzyHits: 0,
  bossSeconds: null,
  goldenTarget: false,
}

const medal = (id: string, name: string, line: string, feat: Feat): Medal => ({ id, name, line, feat })
/** The id of every world's fourth medal, its Hidden Gold (#1304). */
export const HIDDEN_GOLD_ID = 'hiddenGold'
/** Every world's fourth medal (#1304): its line names the world, never where on the ride the target is. */
const hiddenGold = (line: string): Medal => medal(HIDDEN_GOLD_ID, 'Hidden Gold', line, { kind: 'goldenTarget' })

export const LEVEL_MEDALS: Readonly<Record<string, readonly [Medal, Medal, Medal, Medal]>> = {
  level1: [
    medal('goldRush', 'Gold Rush', 'Pop all 3 golden balloons', { kind: 'goldens', count: 3 }),
    medal('blimpBuster', 'Blimp Buster', 'Bring the Golden Blimp down in 12 seconds', { kind: 'boss', seconds: 12 }),
    medal('hotStreak', 'Hot Streak', 'Chain 20 hits in a row', { kind: 'combo', count: 20 }),
    hiddenGold('Spot the gold bullseye in the park'),
  ],
  level2: [
    medal('scorpionWrangler', 'Scorpion Wrangler', 'Beat the Giant Scorpion in 14 seconds', { kind: 'boss', seconds: 14 }),
    medal('deadEye', 'Dead Eye', 'Hit 7 shots in 10, firing 30 or more', { kind: 'accuracy', percent: 70, minShots: 30 }),
    medal('sandstorm', 'Sandstorm', 'Chain 25 hits in a row', { kind: 'combo', count: 25 }),
    hiddenGold('Spot the gold bullseye in the sand'),
  ],
  level3: [
    medal('krakenTamer', 'Kraken Tamer', 'Beat the Kraken in 14 seconds', { kind: 'boss', seconds: 14 }),
    medal('steadyHand', 'Steady Hand', 'Miss nothing through a Frenzy', { kind: 'frenzyClean' }),
    medal('tidalChain', 'Tidal Chain', 'Chain 25 hits in a row', { kind: 'combo', count: 25 }),
    hiddenGold('Spot the gold bullseye by the sea'),
  ],
  level4: [
    medal('yetiHunter', 'Yeti Hunter', 'Beat the Yeti in 14 seconds', { kind: 'boss', seconds: 14 }),
    medal('coldEye', 'Cold Eye', 'Hit 3 shots in 4, firing 30 or more', { kind: 'accuracy', percent: 75, minShots: 30 }),
    medal('avalanche', 'Avalanche', 'Chain 25 hits in a row', { kind: 'combo', count: 25 }),
    hiddenGold('Spot the gold bullseye in the snow'),
  ],
  level5: [
    medal('titanBreaker', 'Titan Breaker', 'Beat the Magma Titan in 15 seconds', { kind: 'boss', seconds: 15 }),
    medal('coolHead', 'Cool Head', 'Miss nothing through a Frenzy', { kind: 'frenzyClean' }),
    medal('firestorm', 'Firestorm', 'Chain 30 hits in a row', { kind: 'combo', count: 30 }),
    hiddenGold('Spot the gold bullseye by the lava'),
  ],
  level6: [
    medal('cleanClimb', 'Clean Climb', 'Take the V8 way round and hit no climber', { kind: 'cleanRoute' }),
    medal('snakeCharmer', 'Snake Charmer', 'Beat Medusa in 15 seconds', { kind: 'boss', seconds: 15 }),
    medal('ratRace', 'Rat Race', 'Chain 20 hits in a row', { kind: 'combo', count: 20 }),
    hiddenGold('Spot the gold bullseye in the gym'),
  ],
  level7: [
    medal('chopperDown', 'Chopper Down', 'Ground the Helicopter in 12 seconds', { kind: 'boss', seconds: 12 }),
    medal('neonEye', 'Neon Eye', 'Hit 3 shots in 4, firing 30 or more', { kind: 'accuracy', percent: 75, minShots: 30 }),
    medal('gridlock', 'Gridlock', 'Chain 25 hits in a row', { kind: 'combo', count: 25 }),
    hiddenGold('Spot the gold bullseye in the city'),
  ],
  // No boss medal yet: its three were set while the Golden Blimp held the boss slot (#870).
  level8: [
    medal('birdwatcher', 'Birdwatcher', 'Hit 3 shots in 4, firing 30 or more', { kind: 'accuracy', percent: 75, minShots: 30 }),
    medal('stillWater', 'Still Water', 'Miss nothing through a Frenzy', { kind: 'frenzyClean' }),
    medal('canopyChain', 'Canopy Chain', 'Chain 25 hits in a row', { kind: 'combo', count: 25 }),
    hiddenGold('Spot the gold bullseye in the ruins'),
  ],
  level9: [
    medal('kiteCutter', 'Kite Cutter', 'Chain 20 hits in a row', { kind: 'combo', count: 20 }),
    medal('lookout', 'Lookout', 'Hit 7 shots in 10, firing 30 or more', { kind: 'accuracy', percent: 70, minShots: 30 }),
    medal('fairWinds', 'Fair Winds', 'Miss nothing through a Frenzy', { kind: 'frenzyClean' }),
    hiddenGold('Spot the gold bullseye in the clouds'),
  ],
  level10: [
    medal('hotHand', 'Hot Hand', 'Chain 20 hits in a row', { kind: 'combo', count: 20 }),
    medal('sharpEye', 'Sharp Eye', 'Hit 7 shots in 10, firing 30 or more', { kind: 'accuracy', percent: 70, minShots: 30 }),
    medal('steadyNerve', 'Steady Nerve', 'Miss nothing through a Frenzy', { kind: 'frenzyClean' }),
    hiddenGold('Spot the gold bullseye down the mine'),
  ],
}

/** The longest combo any medal asks for: a chain this long wins every combo medal (the smoke primes it). */
export const LONGEST_COMBO_MEDAL = Math.max(
  ...Object.values(LEVEL_MEDALS).flatMap((ms) => ms.map((m) => (m.feat.kind === 'combo' ? m.feat.count : 0))),
)

export function levelMedals(levelId: string): readonly Medal[] {
  return LEVEL_MEDALS[levelId] ?? []
}

export function featMet(feat: Feat, run: MedalRun): boolean {
  switch (feat.kind) {
    case 'goldens':
      return run.goldens >= feat.count
    case 'boss':
      return run.bossSeconds !== null && run.bossSeconds <= feat.seconds
    case 'combo':
      return run.bestCombo >= feat.count
    case 'frenzyClean':
      return run.frenzyShots > 0 && run.frenzyHits >= run.frenzyShots
    case 'accuracy':
      return run.shotsFired >= feat.minShots && run.hits * 100 >= feat.percent * run.shotsFired
    case 'cleanRoute':
      return run.route === 'hard' && run.bystandersHit === 0
    case 'goldenTarget':
      return run.goldenTarget
  }
}

/** Ids of the level's medals this run won, in the level's order; none for no run (a daily, `store` `medalRun`). */
export function medalsWon(levelId: string, run: MedalRun | null): string[] {
  if (!run) return []
  return levelMedals(levelId)
    .filter((m) => featMet(m.feat, run))
    .map((m) => m.id)
}
