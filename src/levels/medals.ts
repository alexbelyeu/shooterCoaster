/**
 * Medals (#879): four named feats per level, the reason to ride a 3-star level again. Each is a predicate over the
 * run's stats (`MedalRun`, read from the game store as the run ends); a campaign run's medals are saved per level
 * (`savedMedals`, `savedMedals.ts`), a daily earns none. Pure: no React, three.js or store imports. A new level adds its
 * four here: its boss, a set piece only it has, one of skill, then its Hidden Gold (#1304), hitting the world's hidden golden target (`LevelRide.goldenTarget`). Only the lazy results and level select screens import it, so the table stays out of the startup JS.
 */
import type { Route } from '@/track/mechanics'

/** What a run did that medals read. */
export interface MedalRun {
  shotsFired: number
  hits: number
  bestCombo: number
  /** Bystanders hit this run. */
  bystandersHit: number
  route: Route
  /** Shots fired and hits made while a FRENZY's slow-mo is on. */
  frenzyShots: number
  frenzyHits: number
  /** Game seconds from the boss's arrival to its defeat; null when it wasn't beaten. */
  bossSeconds: number | null
  /** The words the run's set pieces sent, once per time (the store's `feats`). */
  feats: readonly string[]
}

export type Feat =
  /** What only this world has, done `count` times: the word its set piece already sends (a banner's or a bonus popup's label, #2463). */
  | { kind: 'setPiece'; word: string; count: number }
  | { kind: 'boss'; seconds: number }
  | { kind: 'combo'; count: number }
  | { kind: 'frenzyClean' }
  | { kind: 'accuracy'; percent: number; minShots: number }
  /** The hard way round (a junction's switch shot) with no bystander hit. */
  | { kind: 'cleanRoute' }

export interface Medal {
  id: string
  name: string
  /** What to do, in the showman's voice. */
  line: string
  feat: Feat
  /** What the results count its misses in (`nextMedal.ts`), where the feat's kind doesn't say. */
  unit?: string
}

export const NO_RUN: MedalRun = {
  shotsFired: 0,
  hits: 0,
  bestCombo: 0,
  bystandersHit: 0,
  route: 'easy',
  frenzyShots: 0,
  frenzyHits: 0,
  bossSeconds: null,
  feats: [],
}

/** `id` is the saved key of a level's slot and never changes: a medal won under an older feat counts for the one that replaced it (#2463). */
const medal = (id: string, name: string, line: string, feat: Feat, unit?: string): Medal => ({ id, name, line, feat, unit })
const setPiece = (id: string, name: string, line: string, word: string, count = 1, unit?: string): Medal =>
  medal(id, name, line, { kind: 'setPiece', word, count }, unit)
/** The world's boss beaten within `seconds` of arriving. */
const boss = (id: string, name: string, how: string, seconds: number): Medal => medal(id, name, `${how} in ${seconds} seconds`, { kind: 'boss', seconds })
const steady = (id: string, name: string): Medal => medal(id, name, 'Miss nothing through a Frenzy', { kind: 'frenzyClean' })
const sharp = (id: string, name: string, how: string, percent: number): Medal => medal(id, name, `${how}, firing 30 or more`, { kind: 'accuracy', percent, minShots: 30 })
/** The id of every world's fourth medal, its Hidden Gold (#1304). */
export const HIDDEN_GOLD_ID = 'hiddenGold'
/** Every world's fourth medal (#1304): its line names the world, never where on the ride the target is. */
const hiddenGold = (line: string): Medal => setPiece(HIDDEN_GOLD_ID, 'Hidden Gold', line, 'goldenTarget')

/** Four a level: its boss in a time, what only this world has (`setPiece`), one of skill, and its Hidden Gold last. */
export const LEVEL_MEDALS: Readonly<Record<string, readonly [Medal, Medal, Medal, Medal]>> = {
  level1: [
    setPiece('goldRush', 'Gold Rush', 'Pop all 3 golden balloons', 'goldenBalloon', 3, 'balloon'),
    boss('blimpBuster', 'Blimp Buster', 'Bring the Golden Blimp down', 12),
    medal('hotStreak', 'Hot Streak', 'Chain 100 hits in a row', { kind: 'combo', count: 100 }),
    hiddenGold('Spot the gold bullseye in the park'),
  ],
  level2: [
    boss('scorpionWrangler', 'Scorpion Wrangler', 'Beat the Giant Scorpion', 14),
    sharp('deadEye', 'Dead Eye', 'Hit 7 shots in 10', 70),
    setPiece('sandstorm', 'Sun Catcher', 'Light the pyramid with the sun mirror', 'Let There Be Light!'),
    hiddenGold('Spot the gold bullseye in the sand'),
  ],
  level3: [
    boss('krakenTamer', 'Kraken Tamer', 'Beat the Kraken', 14),
    steady('steadyHand', 'Steady Hand'),
    setPiece('tidalChain', 'Whale of a Time', 'Cut the whale free of her net', 'Whale Freed!'),
    hiddenGold('Spot the gold bullseye by the sea'),
  ],
  level4: [
    boss('yetiHunter', 'Yeti Hunter', 'Beat the Yeti', 14),
    sharp('coldEye', 'Cold Eye', 'Hit 3 shots in 4', 75),
    setPiece('avalanche', 'Ice Breaker', 'Let the mammoth out of the ice', 'mammoth'),
    hiddenGold('Spot the gold bullseye in the snow'),
  ],
  level5: [
    boss('titanBreaker', 'Titan Breaker', 'Beat the Magma Titan', 15),
    steady('coolHead', 'Cool Head'),
    setPiece('firestorm', 'Cork Popper', 'Shoot the cork out of the volcano', 'Uncorked!'),
    hiddenGold('Spot the gold bullseye by the lava'),
  ],
  level6: [
    medal('cleanClimb', 'Clean Climb', 'Take the V8 way round and hit no climber', { kind: 'cleanRoute' }, 'climber'),
    boss('snakeCharmer', 'Snake Charmer', 'Beat Medusa', 15),
    setPiece('ratRace', 'Safe Hands', 'Catch the climber who falls', 'Caught!'),
    hiddenGold('Spot the gold bullseye in the gym'),
  ],
  level7: [
    boss('chopperDown', 'Chopper Down', 'Ground the Helicopter', 12),
    sharp('neonEye', 'Neon Eye', 'Hit 3 shots in 4', 75),
    setPiece('gridlock', 'Lights Out', 'Down the spotters, then 8 of their drones', 'Blind!', 8, 'drone'),
    hiddenGold('Spot the gold bullseye in the city'),
  ],
  level8: [
    boss('birdwatcher', 'Temple Raider', 'Beat the Temple Guardian', 15),
    steady('stillWater', 'Still Water'),
    setPiece('canopyChain', 'Dry Spell', 'Run the falls dry', 'The Falls Run Dry!'),
    hiddenGold('Spot the gold bullseye in the ruins'),
  ],
  level9: [
    boss('kiteCutter', 'Kite Cutter', 'Beat the Kite Fortress', 13),
    sharp('lookout', 'Lookout', 'Hit 7 shots in 10', 70),
    setPiece('fairWinds', 'Cast Off', 'Shoot the airship off her moorings', 'Cargo Away!'),
    hiddenGold('Spot the gold bullseye in the clouds'),
  ],
  level10: [
    setPiece('hotHand', 'Rock Song', 'Shoot the geode and make it sing', 'The Geode Sings!'),
    boss('sharpEye', 'Wyrm Turner', 'Beat the Mine Wyrm', 13),
    steady('steadyNerve', 'Steady Nerve'),
    hiddenGold('Spot the gold bullseye down the mine'),
  ],
}

export function levelMedals(levelId: string): readonly Medal[] {
  return LEVEL_MEDALS[levelId] ?? []
}

export function featMet(feat: Feat, run: MedalRun): boolean {
  switch (feat.kind) {
    case 'setPiece':
      return run.feats.filter((word) => word === feat.word).length >= feat.count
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
  }
}

/** Ids of the level's medals this run won, in the level's order; none for no run (a daily, `store` `medalRun`). */
export function medalsWon(levelId: string, run: MedalRun | null): string[] {
  if (!run) return []
  return levelMedals(levelId)
    .filter((m) => featMet(m.feat, run))
    .map((m) => m.id)
}
