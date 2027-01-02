import type { LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { STAR_SHARES, CHAMPION } from '../scoring'
// The ride as plain numbers: the ride elements that build it stay out of the startup JS (#863). Every other generated
// ride is its world chunk's (`World.rides`), out of the startup JS altogether (#960).
import { PARK_LEVEL_RIDE } from '../environments/biomes/themePark/parkLevel'
import { onLook, over, withWavesAt } from './shared'

/** Level 1's lift-hill rings (`formationOrigin`). */
const LIFT_RINGS = { ahead: 700, side: 250, up: 150 }
/** The first of them (#2567), small, in the great carousel's open middle, where its canopy hides few from the climb. */
const CAROUSEL_RING = { ahead: 230, side: 0, up: 30 }
/**
 * Level 1's small rings over the rails (#2466), where an upright phone sees them too: one balloon of each colour, in view by
 * each of the Barker's calls at 21, 27 and 33 s, then up the second lift to the Blimp. The 33 s ring has flown in
 * before the 32 s one slips away, or a slow player's chain lapses between them (#3033).
 */
const RAIL_RINGS = { ahead: 550, side: 0, up: 170 }
/** The 32 s ring is one short (#3307, `CLIMB_BALLOON`). */
const railRings = (at: number[], count = 5): [number[], PacedWave] => [at, { type: 'balloon', count, formation: 'ring', formationOrigin: RAIL_RINGS }]

/** The Hall of Mirrors' balloons (#1369) hang in level 1's tunnel from this second, before the car reaches it (15.5 s), the first at its mouth for the way down (#3146). */
const TUNNEL_BALLOONS_AT = 14
/**
 * Level 1's balloons round the inside of the loop (#2557): the way up's hang from before the car goes in (27.3 s), the way
 * down's and the way out's while those are still over its head, out of view: none is popped from below on the way in or
 * appears in front of the rider.
 */
const LOOP_UP_AT = 26
const LOOP_DOWN_AT = 28
const LOOP_OUT_AT = 30

/**
 * Rows on the look (#3146), still up once a wide screen has cleared the waves round them: over the first drop's crest (13 s)
 * and into the turn past the picnic tables (20 s), the last left over for the second before the giraffe (#3270). Two up the
 * second lift outlast the fireworks that clear a slow player's view by night (#3303).
 */
const CREST_AT = 11
const PICNIC_AT = 18
const SECOND_LIFT_AT = 34
const spares = (count: number) => onLook('balloon', 'line', 1, count, 600, 0, 40)

/**
 * Sent twice for an upright phone over the start of the lift hill (#3307), between the opening row and the carousel's ring. One comes from the 32 s rail ring and one
 * from the loop's way out, each next to its row in the list, so no other wave's seeded slots move. The Barker's Call pays a fifth of the balloons' points, so their count stays a multiple of five.
 */
const CLIMB_BALLOON: [number[], PacedWave] = [[2], onLook('balloon', 'ring', 0.6, 1, 750, 0, 40)]

/**
 * On the turn that swings the Blimp out of sight (#3120), two to his right (#3146): in view
 * from 45.4 s until he is back (46.2 s). One he drifts in front of, or nearer than the wheel's last loose balloon (~520 off),
 * so that one is left over, costs a hit on him later and he falls up to 3 s late.
 */
const TURN_BALLOONS_AT = 44
const TURN_BALLOONS = [onLook('balloon', 'ring', 0.6, 1, 300, 340, 130), onLook('balloon', 'ring', 0.6, 1, 350, 290, 50)]
/** Two more a second before them (#3240), beyond him, so the last of his towed balloons is shot first and they fill the turn after it. */
const FAR_TURN_AT = 43
const FAR_TURN = [onLook('balloon', 'ring', 0.6, 1, 650, 560, 130), onLook('balloon', 'ring', 0.6, 1, 600, 640, 90)]

/** For a slow player down to the Blimp's last towed balloon (#3303): under and beyond him, as he hides any higher or a closer pair. */
const TOW_BALLOONS_AT = 51
const TOW_BALLOONS = onLook('balloon', 'line', 2, 2, 720, 0, -150)

/**
 * For a player at four hits a second (#3368), who clears each ring before the next flies in: small rows on the look, each in view
 * 1.3 to 2 s after its second. The first three stand in the list for three of the wheel's spill, most of them out of view until the
 * Blimp's fight, and the rest come last, so no other wave's seeded slots move.
 */
const quick = (at: number, count: number, ahead: number, up = 40): [number[], PacedWave] => [[at], onLook('balloon', 'line', 1, count, ahead, 0, up)]
const SPILL_SPARES = [quick(32, 1, 800), quick(37, 1, 800, 110), quick(17, 1, 700)]
const QUICK_BALLOONS = [quick(2, 2, 1000, 50), quick(3, 1, 700, 50), quick(7, 1, 900), quick(37, 1, 1100, 60)]
/**
 * For the same player in the Blimp's fight (#3406), who is down to him alone as he swings out of sight and again before `TOW_BALLOONS`: one in
 * view under him at 50 s, and two on the turn, before and after `FAR_TURN`'s.
 */
const QUICK_FIGHT: [number[], PacedWave][] = [
  [[49], onLook('balloon', 'line', 2, 1, 720, 0, -150)],
  [[42], FAR_TURN[0]],
  [[43], onLook('balloon', 'ring', 0.6, 1, 500, 800, 90)],
]

export const level1: LevelConfig = {
  id: 'level1',
  name: 'Theme Park',
  description: 'Pop my golden blimp',
  nightDescription: 'Pop my fireworks',
  order: 1,
  biome: 'themePark',
  // 159 balloons and 10 balloon animals (2228) + their 30 loose balloons and 10 bunches (640, `balloonSplit.ts`) + the
  // Barker's Call's 468 (a fifth of the 180 balloons before the boss paid twice, `barkerCall.ts`) + the Golden Blimp's 5 golden balloons
  // and reward (bossSpecs.ts) + the 25 prize balloons its crew lob and it spills (`BLIMP_PRIZE`) = 4475, + tricks = 5035, + the champion = 5155
  maxScore: 159 * 13 + 10 * 20 + 30 * 13 + 10 * 25 + (180 * 13) / 5 + 5 * 65 + 400 + 25 * 15 + 16 * 35 + CHAMPION.score,
  message: 'Well, that was easy...',
  nextLevel: 'level2',
  // The ride kit's classic (#863, `parkTrack.ts`): a station launch, a lift hill, camelbacks, past the Ferris wheel.
  ride: { ...PARK_LEVEL_RIDE, goldenTarget: { at: 20, side: -120, up: 30, fast: { at: 12, side: -96, up: 30 } } },
  goldenBalloons: 3,
  barkerCall: true,
  champion: true,
  mechanics: { highStriker: true, blimpPrizes: true },
  ...withWavesAt(paceLevel({
    waves: [
      // Out of the station, lines across the midway (#1192): a row to sweep, not a hoop that reads as one bunch from the platform.
      // Near and low, so at GO big balloons hang beside and under the wave's sign, not behind it (#2297).
      { type: 'balloon', count: 17, waveLabel: 'Pop em!', formation: 'line', ...over(600, 0, -20, 1.6), weight: 3 },
      // Up the lift hill, a ring at 3, 6 and 9 s: the first in the great carousel's open middle (#2567), then up in the sky it
      // looks at, either side of the lift so its rails hide none of them. Each flies in before the last is popped; the 9 s
      // one is placed for the view over the top (#2412).
      { type: 'balloon', count: 10, waveLabel: 'Up they go!', formation: 'ring', formationOrigin: CAROUSEL_RING, formationSpread: 0.26, weight: 3 },
      { type: 'balloon', count: 10, formation: 'ring', formationOrigin: LIFT_RINGS, weight: 3 },
      { type: 'balloon', count: 9, formation: 'ring', formationOrigin: LIFT_RINGS, weight: 3 },
      // Then Vs spread wide (#1059): a ring seen edge-on down the track, or rings lined up behind each other, stacked
      // balloons in one aim circle. More balloons than the model player can pop before they slip away (`BALLOON_FLIGHT`),
      // and the last waves split so a few Vs are in view at a time, not the whole finale.
      // Eight more hang in the Hall of Mirrors instead (#1369, `TUNNEL_BALLOONS_AT`).
      // The first V hangs straight ahead and closer, for an upright phone in the last second before the tunnel (#2772).
      { type: 'balloon', count: 12, waveLabel: 'More Balloons!', formation: 'v', ...over(600, 0, 60, 1.8), weight: 3 },
      // Balloon animals (#1608): each pops into three loose balloons, a flurry to catch before they scatter out of view.
      { type: 'balloonAnimal', count: 5, waveLabel: 'Balloon Animals!', formation: 'line', formationSpread: 3, weight: 3 },
      { type: 'balloon', count: 8, formation: 'v', formationSpread: 3, weight: 3 },
      { type: 'balloonAnimal', count: 5, formation: 'v', ...over(600, 100, 60, 2), weight: 10 },
      // The Runaway Wheel (#1372, `runawayWheel.ts`): its gondolas spill prize balloons as it rolls from 30 s, a handful
      // flung from wherever it has got to at 31 s. A second spill wave slowed the pacing player's boss kill to 19.5 s (the
      // tow phase left the blimp unframed 55 s on, level1's pacing gate): `RAIL_RINGS` follow instead.
      { type: 'balloon', count: 5, spill: true, weight: 14 },
    ],
    boss: 'goldenBlimp',
  }), ...SPILL_SPARES, railRings([19, 26]), railRings([32], 4), CLIMB_BALLOON, railRings([33, 35, 36]), [[TUNNEL_BALLOONS_AT], { type: 'balloon', count: 8, tunnel: true }], [[LOOP_UP_AT], { type: 'balloon', count: 8, waveLabel: 'Loop the Loop!', loop: 'up' }], [[LOOP_DOWN_AT], { type: 'balloon', count: 8, loop: 'down' }], [[LOOP_OUT_AT], { type: 'balloon', count: 8, loop: 'out' }], CLIMB_BALLOON, [[FAR_TURN_AT], FAR_TURN[0]], [[FAR_TURN_AT], FAR_TURN[1]], [[TURN_BALLOONS_AT], TURN_BALLOONS[0]], [[TURN_BALLOONS_AT], TURN_BALLOONS[1]], [[TOW_BALLOONS_AT], TOW_BALLOONS], ...QUICK_FIGHT, [[CREST_AT], spares(2)], [[PICNIC_AT], spares(4)], [[SECOND_LIFT_AT], spares(2)], ...QUICK_BALLOONS),
  starThresholds: STAR_SHARES,
  environment: { treeCount: 120 },
}
