/**
 * Pure scoring helpers shared by gameplay (EnemySpawner), the results screen and
 * unit tests. No React, three.js or DOM imports: keep it that way so it can be
 * tested under plain Node.
 */
import type { EnemyType, EnemyWave, LevelConfig } from '@/types/level'
import { bossMaxScore, type BossSpec } from '@/entities/bosses/bossModel'
import { BALLOON_SPLIT } from '@/levels/balloonSplit'
import { CLUTCH, clutchCount } from '@/entities/enemies/toucanCarry'
import type { Gust } from '@/combat/crosswind'

/** Points awarded per kill, before the combo multiplier (`combat/comboTiers.ts`). */
export const SCORE_VALUES: Record<EnemyType, number> = {
  balloon: 13,
  balloonAnimal: 20,
  crow: 15,
  toucan: 15,
  snapjaw: 15,
  templeSpider: 15,
  skua: 15,
  scorpion: 20,
  shark: 25,
  // 24, not 18 (#2171): level 3's lines are of three, so a line pays what a line of four did.
  jellyfish: 24,
  flyingFish: 12,
  snowman: 20,
  snowmanScout: 15,
  snowmanBrute: 35,
  emberWisp: 12,
  lavaGolem: 35,
  fireImp: 18,
  infernalDrake: 60,
  climber: 20,
  rat: 18,
  dustBunny: 12,
  lanternfly: 15,
  hoverDrone: 15,
  billboardBot: 20,
  repairDrone: 25,
  kiteRaider: 15,
  bat: 15,
  ghostLantern: 20,
  skeletonMiner: 25,
  stormPuff: 15,
  skyManta: 20,
}

/**
 * What a kill frees (#1339): a skeleton miner's headlamp flame lifts out of it as a ghost lantern (`joinEnemy.ts`
 * `riseGhostLantern`), one more enemy for every miner shot, so `maxScore`, the leaderboard's limits and the kill counts
 * count it as the level's own.
 */
export const FREES: Partial<Record<EnemyType, EnemyType>> = { skeletonMiner: 'ghostLantern' }

/**
 * Level 7's repair drones (#1613, `entities/enemies/botRepair.hot.ts`): a bot wave's `repairCrew` drones each rebuild up
 * to `kits` of its bots shot down near them, each bot once, and a rebuilt bot is worth its points again.
 */
export const REPAIR = { crew: 'repairDrone', rebuilds: 'billboardBot', kits: 2 } as const

/** Some enemies of one type. */
export interface EnemyGroup {
  type: EnemyType
  count: number
}

const NONE: readonly EnemyGroup[] = []

/** A flying-fish shoal's hunting shark (#1921, `EnemyWave.shoal`). */
export const SHOAL_HUNTER: readonly EnemyGroup[] = [{ type: 'shark', count: 1 }]

/** The enemies a wave adds to the run past its own members, and how many at most: what its kills free, a shoal's hunter, its repair crew and the bots the crew rebuilds. */
export function addedBy(wave: Pick<EnemyWave, 'count' | 'type' | 'repairCrew' | 'shoal'>): readonly EnemyGroup[] {
  const freed = FREES[wave.type]
  if (freed) return [{ type: freed, count: wave.count }]
  if (wave.shoal) return SHOAL_HUNTER
  const crew = wave.repairCrew ?? 0
  return crew > 0 ? [{ type: REPAIR.crew, count: crew }, { type: REPAIR.rebuilds, count: crew * REPAIR.kits }] : NONE
}

/** What shooting a bystander costs (#518): about one level-6 enemy. */
export const BYSTANDER_PENALTY = SCORE_VALUES.rat

/** A penalty only lowers the score, never below 0. */
export function scoreAfterPenalty(score: number, penalty: number): number {
  return Math.max(0, score - penalty)
}

/** A level's bonus golden balloons (`LevelConfig.goldenBalloons`): always out, outside the waves and `maxScore` (EnemySpawner). */
export const GOLDEN_BALLOON = { score: SCORE_VALUES.balloon * 5 } as const
/** Every world's hidden golden target (#1304, `LevelRide.goldenTarget`): out until the boss's tell, outside the waves and `maxScore`. */
export const GOLDEN_TARGET = { score: 100 } as const
/**
 * Level 5's "Uncorked!" (#1379): the rider's shot blows the volcano's plug (`plug.ts`), base points before the combo, in its
 * `maxScore`. `event` is the blow-out's either way (`volcano:uncorked`, `{ byRider, at }`), which the Eruption wave waits on.
 */
export const UNCORKED = { score: 120, event: 'volcano:uncorked' } as const
/** Its collision target's id: here, not in `goldenTarget.ts`, so the e2e state in the startup JS names it without the bullseye. */
export const GOLDEN_TARGET_ID = 'golden-target'
/** A world's champion beaten (#2648, `LevelConfig.champion`), before the combo, in its level's `maxScore`. */
export const CHAMPION = { score: 120 } as const
/** Each visit of a Night Ride's sight (#2510, `World.nightSight`), or a rare visitor's (#2561), shot: a bonus outside `maxScore`, at most `maxVisits` a ride. */
export const NIGHT_SIGHT = { score: 20, maxVisits: 6 } as const
/** Each of Ring the Bell's fireworks shells (#1368, level 1's High Striker, `mechanics.highStriker`): a bonus outside `maxScore`. */
export const BELL_SHELL = { score: SCORE_VALUES.balloon * 2 } as const
/**
 * The Golden Blimp's prize balloons (#2256, level 1, `mechanics.blimpPrizes`): its crew lob some on the tow and the rest pour out once it is beaten, each
 * a kill counted in `maxScore`. Their ids' prefix is here so the e2e sight names them without the park's chunk.
 */
export const BLIMP_PRIZE = { count: 25, score: 15, idPrefix: 'blimp-prize-' } as const
/**
 * The encore's prizes (#2686, `mechanics.encore`): beaten early, a boss bursts into them, each a kill counted in `maxScore`,
 * the last one bigger and worth `last`.
 */
export const ENCORE_PRIZE = { count: 10, score: 10, last: 30, idPrefix: 'encore-prize-' } as const
export const ENCORE_POINTS = (ENCORE_PRIZE.count - 1) * ENCORE_PRIZE.score + ENCORE_PRIZE.last
/** Each of Free the Whale's net floats (#1380, level 3, `biomes/ocean/whaleRescue.ts`) and the fourth's rescue: bonuses outside `maxScore`. */
export const WHALE_FLOAT = { score: 20 } as const
export const WHALE_FREED = { score: 100 } as const
/** The catch (#1393, level 6, `biomes/gym/theCatch.ts`): the falling climber caught with a shot on the quickdraw, in `maxScore`, never a kill. */
export const THE_CATCH = { score: 100 } as const

/** Crosswind (#1398): a kill a gust carried the shot onto (`combat/crosswind.ts` `readsTheWind`) pays this on top of its points. */
export const READ_THE_WIND = { bonus: 10, label: 'Read the Wind!', readsPerSecond: 2 } as const

/** The crosswind's share of `maxScore` (#1398): `READ_THE_WIND.readsPerSecond` reads in every second a gust blows. */
export function crosswindBonus(gusts: readonly Gust[] | undefined): number {
  if (!gusts) return 0
  const seconds = gusts.reduce((n, g) => n + g.end - g.start, 0)
  return Math.round(seconds * READ_THE_WIND.readsPerSecond) * READ_THE_WIND.bonus
}

// A thunderhead shot down (#1401): `THUNDERHEAD`, `thunderheadCount` and `thunderheadBonus` live with its rules in the sky
// world's chunk (`entities/enemies/puffMerge.ts`), so the code every level loads carries none of them.

/**
 * Sky Harbour's Slip the Moorings (#1399, `mechanics.moorings`): the airship's cargo crates (each a target
 * worth `crateScore`) and the kite raiders who bail out of its gondola, all counted in `maxScore` (`mooringsMaxScore`).
 */
export const SLIP_THE_MOORINGS = { crates: 8, crateScore: 20, raiders: 4 } as const

/** What Slip the Moorings adds to a level's `maxScore`: every crate and bailing raider, on the level that has it. */
export function mooringsMaxScore(level: Pick<LevelConfig, 'mechanics'>): number {
  const m = SLIP_THE_MOORINGS
  return level.mechanics?.moorings ? m.crates * m.crateScore + m.raiders * SCORE_VALUES.kiteRaider : 0
}

/**
 * Each of the shrine's masks behind level 8's dry falls (#1416, the `sluice` mechanic), counted in `maxScore`. Its
 * targets' ids, and the sluice gate's glyph's, are here so the e2e hook names them without the jungle's chunk.
 */
export const SHRINE_MASK = { score: SCORE_VALUES.toucan * 2, count: 7, idPrefix: 'shrine-mask-' } as const
export const SLUICE_GLYPH_ID = 'sluice-glyph'

/**
 * A lava bomb's airburst (#1377, level 5, `mechanics.lavaBombs`): its blast's kills score as kills, and each past the first
 * adds `perExtraKill` (at most `maxExtraKills`) at the combo of the moment, on the bonus side: outside `maxScore`'s base.
 */
export const AIRBURST = { perExtraKill: 10, maxExtraKills: 5 } as const

/** The airburst's bonus, before the combo multiplier, for `kills` enemies in its blast. */
export function airburstBonus(kills: number): number {
  return Math.min(Math.max(0, kills - 1), AIRBURST.maxExtraKills) * AIRBURST.perExtraKill
}

/**
 * A sand wake shot under the sand (#1361, `entities/spawning/sandWake.ts`): its kill plus this, with its popup's label.
 * `maxScore` counts it for every wake, though a slot with no clear way in (`planWake` null, under 15% of them on level 2)
 * walks on the surface instead: a little slack in the star thresholds, never a score past `maxScore`.
 */
export const UNEARTHED = { score: 15, label: 'Unearthed!' } as const

/** The creepers' share of level 8's `maxScore`: every one cut (`CREEPER_CUT.count * CREEPER_CUT.score`, pinned by `overgrowth.test.ts`). Lives here so the registry's test doesn't pull the jungle's `overgrowth.ts` in (`CREEPER_SECONDS.length` is `count`, pinned by its test). */
export const OVERGROWTH_BONUS = 125
/**
 * A snowman a brute threw at the car, shot in flight (#1609, `entities/enemies/bruteThrow.hot.ts`): its kill plus this,
 * with its popup's label. A bonus outside `maxScore` (a brute may find no snowman to throw); each brute throws once, so a
 * level has at most one per brute (`thrownAllies`, the server's limits).
 */
export const SNOWBALLED = { score: 20, label: "Snowball'd!" } as const

/** The most allies a level's brutes can throw: one each. */
export function thrownAllies(waves: readonly Pick<EnemyWave, 'type' | 'count'>[]): number {
  return waves.reduce((n, w) => n + (w.type === 'snowmanBrute' ? w.count : 0), 0)
}

/** How many of a wave's members travel under the sand (`EnemyWave.wakes`). */
export function wakeCount(wave: Pick<EnemyWave, 'count' | 'wakes'>): number {
  return Math.min(wave.count, wave.wakes ?? 0)
}

/** A rat shot in the air off a crash pad (#1394, level 6, `biomes/gym/crashPads.ts`): its kill plus this. */
export const FLIPPED = { score: 15, label: 'Flipped!' } as const

/** How many of a wave's members sit on the crash pads (`EnemyWave.pads`). */
export function padCount(wave: Pick<EnemyWave, 'count' | 'pads'>): number {
  return Math.min(wave.count, wave.pads ?? 0)
}

/** A bat killed while an echo shows it (#1410, `combat/echo.ts`): its kill plus this, with its popup's label. */
export const ECHO_KILL = { score: 10, label: 'Echo!' } as const

/**
 * Level 10's Singing Geode (#1413, `mechanics.singingGeode`): the rider's shot on its crystal, base points before the
 * combo, in its `maxScore`. The bats its cavern-wide echo shows then pay `ECHO_KILL` each: a bonus outside `maxScore`
 * (which bats are still up at the geode depends on the run), which the leaderboard's bound allows (`scoreSources/echo.ts`).
 */
export const GEODE_SINGS = { score: 100 } as const
/** Its crystal's collision target id: here, not in `singingGeode.ts`, so the e2e hook names it without the mine's chunk. */
export const GEODE_TARGET_ID = 'singing-geode'

/**
 * Charge the Jelly (#1374, `jellyCharge.ts`): shots to pop a jelly at once; every hit before the last charges it. Here, so
 * the e2e hook reads it without `jellyCharge.ts`, which then stays in the ocean's chunk.
 */
export const FULL_CHARGE = 3

/** How many of a wave's members come in the dark, an "Echo!" each (`EnemyWave.echo`). */
export function echoCount(wave: Pick<EnemyWave, 'count' | 'echo'>): number {
  return wave.echo ? wave.count : 0
}

/**
 * A drone shot once its squad's spotter is down (#1404, Spotted!, `entities/spawning/surveillance.ts`): its kill plus this, with its
 * popup's label. `maxScore` counts it for every drone of a `spotter` wave but the spotter; a squad whose spotter called
 * the car first flees instead, so blinding every squad is the way to three stars.
 */
export const BLIND = { score: 10, label: 'Blind!' } as const
/** What the spotter calls when its beam finds the car (no points: the squad's flee is the cost). */
export const SPOTTED_LABEL = 'Spotted!'

/** How many of a wave's members can be shot blind: all but the spotter of a `spotter` wave (`EnemyWave.spotter`). */
export function blindCount(wave: Pick<EnemyWave, 'count' | 'spotter'>): number {
  return wave.spotter ? Math.max(0, wave.count - 1) : 0
}

/** A wave's balloon animals' loose balloons, every bunch caught (#1608, `balloonSplit.ts`). */
/** A wave's spider clutches each burst in the air (#1612): a temple spider's points and `CLUTCH.burst`, the swarm's worth. */
export function clutchScore(wave: Pick<EnemyWave, 'type' | 'count' | 'carriers'>): number {
  return clutchCount(wave) * (SCORE_VALUES.templeSpider + CLUTCH.burst)
}

const splitScore = (w: Pick<EnemyWave, 'type' | 'count'>) =>
  w.type === 'balloonAnimal' ? w.count * (BALLOON_SPLIT.loose * SCORE_VALUES.balloon + BALLOON_SPLIT.bunch) : 0

/**
 * A scorpion buried by level 2's dune slip (#1364, `biomes/desert/duneSlip.ts`, which holds its popup's label): its kill plus this.
 * `maxScore` counts it for every member of a `slip` wave: the way to three stars is to shoot the crack, not the pack.
 */
export const BURIED = { score: 20 } as const
/** The dune slip's crack, the `prop` target that sets the slide off (the e2e hook's `slipDune` hits it). */
export const DUNE_SLIP_CRACK_ID = 'dune-slip-crack'

/** How many of a wave's members the dune slip can bury: all of a `slip` wave (`EnemyWave.slip`). */
export function buriedCount(wave: Pick<EnemyWave, 'count' | 'slip'>): number {
  return wave.slip ? wave.count : 0
}

/**
 * A roosting bat shot asleep, its roost not woken (#1610, `entities/enemies/batRoost.ts`): its kill plus this, with its
 * popup's label. `maxScore` counts it for every bat of a `roost` wave: picking a roost off one sleeper at a time is the way to three stars.
 */
export const QUIET = { score: 10, label: 'Quiet!' } as const

/** How many of a wave's members can be shot asleep: every bat of a `roost` wave. */
export function quietCount(wave: Pick<EnemyWave, 'count' | 'roost'>): number {
  return wave.roost ? wave.count : 0
}

/**
 * Σ(count × SCORE_VALUES[type]) over every wave (its bystanders score nothing), each sand wake unearthed, each bat shown by an echo, each crash pad rat flipped, each drone
 * shot blind, each scorpion buried and each roosting bat shot asleep, each balloon animal's loose balloons, each spider clutch burst in the air, each enemy a kill frees (`FREES`), each shoal's hunting shark (`SHOAL_HUNTER`), each repair drone of a crew and each bot it rebuilds (`REPAIR`), plus the boss's weak points and reward: the no-combo, kill-everything score.
 */
export function computeMaxScore(waves: readonly EnemyWave[], boss?: BossSpec): number {
  return waves.reduce((sum, w) => {
    return sum + w.count * SCORE_VALUES[w.type] + wakeCount(w) * UNEARTHED.score + blindCount(w) * BLIND.score + buriedCount(w) * BURIED.score + padCount(w) * FLIPPED.score + quietCount(w) * QUIET.score + echoCount(w) * ECHO_KILL.score + splitScore(w) + clutchScore(w)
      + addedBy(w).reduce((n, g) => n + g.count * SCORE_VALUES[g.type], 0)
  }, boss ? bossMaxScore(boss) : 0)
}

/**
 * Every level's star thresholds (#2206), as shares of `maxScore`. `maxScore` is the base (every point at 1x) while a run's
 * score carries the combo (up to `COMBO_TIERS`' 5x), so a share passes 1 and the ride review's players sit far apart on it
 * (seed 1337): one landing a hit a second (`--hits 1`) scores 0.33-1.22, the default three a second 2.85-3.59. Real first runs
 * score far less (W50: 23 of 28 finishes under a first star of 0.2-0.3), so the first star sits under a player who hits a
 * quarter of every wave and never chains (0.082 on level 3, whose jellies' charge bonuses are much of its maxScore); the
 * second between the review's two players; the third over the default one, for a player who also kills more and keeps
 * the 5x through the bonuses (a perfect run is ~4.8). `LevelRegistry.test.ts` pins all three.
 */
export const STAR_SHARES: [number, number, number] = [0.08, 1.4, 4]

/**
 * Stars earned for `score` against `maxScore`. Thresholds are shares of maxScore for 1, 2 and 3 stars (`STAR_SHARES`);
 * `score` includes the combo multiplier while `maxScore` is the base, so a share past 1 counts. Returns 0-3.
 */
export function computeStars(
  score: number,
  maxScore: number,
  thresholds: readonly [number, number, number],
): 0 | 1 | 2 | 3 {
  if (!(maxScore > 0)) return 0
  const pct = score / maxScore
  if (pct >= thresholds[2]) return 3
  if (pct >= thresholds[1]) return 2
  if (pct >= thresholds[0]) return 1
  return 0
}

/** The score a finished run shows: whole points, never below 0. */
export function shownScore(score: number): number {
  return Math.max(0, Math.round(score))
}

/**
 * A finished run's stars, from its shown score (`shownScore`), so everything about the run agrees on them: the results
 * screen, the score card, the share text, the `level_complete` event and the results music's cut (#797).
 */
export function runStars(score: number, level: Pick<LevelConfig, 'maxScore' | 'starThresholds'>): 0 | 1 | 2 | 3 {
  return computeStars(shownScore(score), level.maxScore, level.starThresholds)
}

export interface NextStar {
  /** 1-3 */
  stars: number
  points: number
}

/** The star above the one `score` earns (per `computeStars`) and the whole points still needed for it; null with all stars or no maxScore. */
export function nextStar(
  score: number,
  maxScore: number,
  thresholds: readonly [number, number, number],
): NextStar | null {
  const earned = computeStars(score, maxScore, thresholds)
  if (!(maxScore > 0) || earned === 3) return null
  // The epsilon keeps a float product like 0.55 × 100 = 55.00000000000001 from asking for a point too many.
  const needed = thresholds[earned] * maxScore - score
  return { stars: earned + 1, points: Math.max(1, Math.ceil(needed - 1e-9)) }
}

/** A finished run's next star (`nextStar` on its shown score), so the results screen's next-star line agrees with its `runStars`. */
export function runNextStar(score: number, level: Pick<LevelConfig, 'maxScore' | 'starThresholds'>): NextStar | null {
  return nextStar(shownScore(score), level.maxScore, level.starThresholds)
}
