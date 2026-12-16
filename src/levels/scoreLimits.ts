/** The most a run can score on each level, for the online leaderboard's server checks: generated into `api/_lib/levelLimits.ts`. */
import type { LevelConfig } from '@/types/level'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import { getAllLevels } from './LevelRegistry'
import { AIRBURST, BELL_SHELL, BLIND, ECHO_KILL, FLIPPED, GOLDEN_BALLOON, GOLDEN_TARGET, READ_THE_WIND, SCORE_VALUES, SHRINE_MASK, OVERGROWTH_BONUS, SLIP_THE_MOORINGS, SNOWBALLED, UNEARTHED, WHALE_FLOAT, WHALE_FREED, airburstBonus, blindCount, crosswindBonus, addedBy, padCount, thrownAllies, wakeCount } from './scoring'
import { SHELL_COUNT } from './environments/biomes/themePark/ringTheBell'
import { FLOAT_COUNT } from './environments/biomes/ocean/whaleRescue'
import { BARKER_CALL, barkerCallBonus } from './barkerCall'
import { FLASH_FREEZE } from '@/combat/flashFreeze'
import { FULL_CHARGE, jellyWorth } from './jellyCharge'
import { BALLOON_SPLIT, looseBalloonCount } from '@/entities/enemies/balloonSplit'
import { CLUTCH, clutchCount } from '@/entities/enemies/toucanCarry'
import { GOLEM_FEED, golemWorth } from '@/entities/enemies/golemFeed.hot'
import { THUNDERHEAD, thunderheadCount } from '@/entities/enemies/puffMerge'

export interface ScoreLimits {
  /** Every kill at the top combo multiplier, golden balloons, the hidden golden target, Ring the Bell's shells, Free the Whale's floats, the falls' shrine masks, every crosswind read, Overgrowth's creepers, a boss's projectiles, Flash Freeze's shatters, lava bombs' airbursts and the brutes' thrown snowmen included (`maxScore` leaves them out). */
  maxScore: number
  maxKills: number
  /** The most one kill can score at the top multiplier: the best enemy, or the boss's last weak point with its reward. */
  maxKillPoints: number
}

/**
 * Every level counts one hidden golden target (#1304): it is its ride's data (`LevelRide.goldenTarget`, in the world's chunk),
 * which this table, built from the registry alone, can't read; `medals.test.ts` holds every level to one.
 */
export function scoreLimits(level: LevelConfig): ScoreLimits {
  const multiplier = COMBO_TIERS[TOP_TIER].multiplier
  const golden = level.goldenBalloons ?? 0
  const boss = level.boss ? BOSS_SPECS[level.boss.type] : undefined
  const thrown = boss?.projectiles
  // Ring the Bell's shells (#1368): level 1's ride is the registry's own (`LevelConfig.ride`), so this table reads it.
  const shells = level.ride?.highStriker ? SHELL_COUNT : 0
  // Free the Whale's floats (#1380), the fourth with the rescue's bonus.
  const floats = level.environment.whale?.rescue ? FLOAT_COUNT : 0
  // Slip the Moorings (#1399): its crates and bailing raiders are in `maxScore`, and each is a kill.
  const moorings = level.environment.moorings ? SLIP_THE_MOORINGS.crates + SLIP_THE_MOORINGS.raiders : 0
  // Shut the falls' masks (#1416).
  const masks = level.sluice ? SHRINE_MASK.count : 0
  // A brute's thrown snowman shot in flight (#1609): one a brute.
  const allies = thrownAllies(level.enemies)
  // The Barker's Call (#1367): bound it as though every balloon were shot while its colour was called (`maxScore` holds a fifth of that).
  const called = (w: { type: keyof typeof SCORE_VALUES }) => (level.barkerCall && w.type === 'balloon' ? BARKER_CALL.multiplier : 1)
  // Echo (#1410): only a bat from a wave in the dark can pay it (`Bat.tsx`), which `maxScore` already counts in full.
  const echoed = (w: { echo?: boolean }) => (w.echo ? ECHO_KILL.score : 0)
  // Crosswind (#1398): bound it as though every enemy, and every moorings crate and raider, were a "Read the Wind!" kill
  // (`maxScore` holds `crosswindBonus`).
  const read = level.crosswind ? READ_THE_WIND.bonus : 0
  // Charge the Jelly (#1374): a jelly pops at its full charge's worth (`maxScore` holds every one popped so).
  // Imps feed the golem (#1611): a golem on a level with imps can die full, its imps' worth in its one kill.
  const imps = level.enemies.some((w) => w.type === 'fireImp')
  const worth = (w: { type: keyof typeof SCORE_VALUES }) =>
    level.jellyCharge && w.type === 'jellyfish' ? jellyWorth(SCORE_VALUES[w.type], FULL_CHARGE)
      : imps && w.type === 'lavaGolem' ? golemWorth(SCORE_VALUES[w.type], GOLEM_FEED.maxFeeds)
      : SCORE_VALUES[w.type] * called(w)
  // A balloon animal's loose balloons (#1608): each a balloon of its colour (so called with it), the last of a bunch with the BUNCH bonus.
  const loose = looseBalloonCount(level.enemies)
  const looseWorth = worth({ type: 'balloon' })
  // Spider clutches (#1612): each burst in the air, or its swarm hatched and shot, worth the same; its carrier shot first pays Dropped!.
  const clutches = level.enemies.reduce((n, w) => n + clutchCount(w), 0)
  const killPoints = [
    ...level.enemies.map((w) => worth(w) + (wakeCount(w) > 0 ? UNEARTHED.score : 0) + (padCount(w) > 0 ? FLIPPED.score : 0) + (blindCount(w) > 0 ? BLIND.score : 0) + echoed(w) + read),
    ...(loose > 0 ? [looseWorth + BALLOON_SPLIT.bunch + read] : []),
    // A thunderhead (#1401): a puff's points and its bonus in one kill.
    ...level.enemies.flatMap((w) => (thunderheadCount(w) > 0 ? [worth(w) + THUNDERHEAD.bonus + read] : [])),
    ...level.enemies.flatMap((w) => addedBy(w).map((g) => SCORE_VALUES[g.type])),
    ...(golden > 0 ? [GOLDEN_BALLOON.score] : []),
    GOLDEN_TARGET.score,
    ...(shells > 0 ? [BELL_SHELL.score] : []),
    ...(floats > 0 ? [WHALE_FLOAT.score + WHALE_FREED.score] : []),
    ...(moorings > 0 ? [SLIP_THE_MOORINGS.crateScore] : []),
    ...(masks > 0 ? [SHRINE_MASK.score] : []),
    ...(boss ? boss.weakPoints.map((w) => w.score + boss.reward) : []),
    ...(thrown ? [thrown.score] : []),
    ...(allies > 0 ? [SCORE_VALUES.snowman + SNOWBALLED.score] : []),
    ...(clutches > 0 ? [SCORE_VALUES.templeSpider + CLUTCH.burst, SCORE_VALUES.toucan + CLUTCH.dropped + read] : []),
  ]
  const calledAll = level.barkerCall
    ? level.enemies.reduce((n, w) => n + w.count * SCORE_VALUES[w.type] * (called(w) - 1), loose * (looseWorth - SCORE_VALUES.balloon)) - barkerCallBonus(level.enemies)
    : 0
  const readAll = level.enemies.reduce((n, w) => n + w.count * read, moorings * read) - crosswindBonus(level.crosswind)
  // Flash Freeze (#1381): every kill's statue shot to pieces (a shatter is no kill).
  const shattered = level.combat?.freeze ? level.enemies.reduce((n, w) => n + w.count, 0) * FLASH_FREEZE.shatterBonus : 0
  // Every lava bomb airbursting with its capped bonus (#1377); its kills are the waves' own.
  const airbursts = (level.lavaBombs?.at.length ?? 0) * airburstBonus(AIRBURST.maxExtraKills + 1)
  const bonus = golden * GOLDEN_BALLOON.score + GOLDEN_TARGET.score + shells * BELL_SHELL.score + (floats > 0 ? floats * WHALE_FLOAT.score + WHALE_FREED.score : 0) + masks * SHRINE_MASK.score + (thrown ? thrown.max * thrown.score : 0) + calledAll + readAll + shattered + airbursts + allies * SNOWBALLED.score
    + (level.overgrowth ? OVERGROWTH_BONUS : 0)
  return {
    maxScore: (level.maxScore + bonus) * multiplier,
    maxKills: level.enemies.reduce((n, w) => addedBy(w).reduce((m, g) => m + g.count, n + w.count), loose + clutches * CLUTCH.swarm + golden + 1 + shells + floats + moorings + masks + (boss?.weakPoints.length ?? 0) + (thrown?.max ?? 0)),
    maxKillPoints: Math.max(0, ...killPoints) * multiplier,
  }
}

export function campaignScoreLimits(): Record<string, ScoreLimits> {
  return Object.fromEntries(getAllLevels().map((level) => [level.id, scoreLimits(level)]))
}
