import type { LevelConfig } from '@/types/level'
import { paceLevel } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

/** Level 9's sky mantas (#1344): a line rising out of the hole in the clouds (its entry comes up out of the floor) beside and
 *  well under the track, over the drop, gliding there spread wide. */
const SKY_MANTAS = { type: 'skyManta', count: 5, formation: 'line', ...over(600, -180, -150, 3) } as const

/** The Kite Fortress's raiders (#2460): the right sail's pair flies over it, the left's and its hangar's under it, clear of its lanterns and core. */
const fortressPair = (up: number, formationSpread = 5) => onLook('kiteRaider', 'line', formationSpread, 2, 1250, 0, up)

/** Kites on the rider's look: puffs would take the view 10 s in over its triangle budget (#2862). */
const kitesAhead = (count: number, ahead = 450, side = 0, up = 40, weight?: number) => onLook('kiteRaider', 'v', 2, count, ahead, side, up, weight)

export const level9: LevelConfig = {
  id: 'level9',
  name: 'Sky Harbour',
  description: 'No ground up here, just kites and thunder',
  nightDescription: 'A ghost ship is out on the clouds',
  order: 9,
  biome: 'sky',
  // 142 kites and puffs up to 33 s, 8 as the boss arrives (#2694) and 8 in the fight (2370) + 10 sky mantas (#1344, 200) +
  // Slip the Moorings' 8 crates and 4 raiders (220, scoring.ts) + the Kite Fortress's two storm lanterns and reward
  // (bossSpecs.ts) = 3310, + the crosswind's 240 (`crosswindBonus`: 24 "Read the Wind!" kills over its 12 s of gusts) = 3550,
  // + six thunderheads (#1401, two in each `merge` wave, `thunderheadBonus`: 25 each over the three puffs it ate) = 3700,
  // + tricks = 4260, + the champion = 4380, + the encore's prizes (#2695) = 4500
  maxScore: 158 * 15 + 8 * 20 + 4 * 15 + 2 * 60 + 400 + 240 + 6 * 25 + 16 * 35 + 40 * SKY_MANTAS.count + CHAMPION.score + ENCORE_POINTS,
  message: 'You cleared Sky Harbour!',
  nextLevel: 'level10',
  // The first ride off Harbour Island (#1172, `skyTrack.ts`), shipped in the sky world's chunk. Kite raiders on the
  // wind in Vs and spirals, swooping, alternating with storm puffs (#1173) in rings and lines, drifting and dodging,
  // ahead of the rider, then the Kite Fortress (#1755) rising out of the cloud sea ahead of the finale's run home. Both
  // enemies get away unscored soon after the rider sees them (`KITE_FLEE`, `PUFF_FLEE`), so a wave holds the view
  // ~4 s: one comes every 3 s (#1176; the weights sum to the 45 s span, so each is the seconds to the next), the last
  // at 33 s for the helix down, and 160 are more than a player clears as they come (`challenge`'s base score share).
  // Thunderheads (#1401): from the second puff wave on, a `merge` wave's puffs drift together in threes into thunderheads
  // (the first puff wave introduces the puff alone, before its gust). The last is only two thunderheads' six, which
  // leaves room for the rows ahead of the rider under the pacing test's four enemies a second.
  // Kite raiders in the Fortress's fight, a pair at a time: off each wing sail as its lantern breaks (#2460) and out of its
  // central cell (#1796), all `ROC_LAUNCH`. They fly in its slipstream further off than it is, so a 2 hits/s player's shots still go to its
  // lanterns and core, and it falls before the run ends (#2105).
  // Sky mantas (#1344) rise out of the hole once the clouds have parted, under the corkscrew (31 s) and the helix (33 s).
  ...withWavesAt(paceLevel({
    waves: [
      { type: 'kiteRaider', count: 9, waveLabel: 'Kite Raiders!', formation: 'v', formationSpread: 2.5, weight: 2 },
      { type: 'stormPuff', count: 6, waveLabel: 'Storm Puffs!', formation: 'ring', formationSpread: 3, weight: 0.01 },
      kitesAhead(2, 900, 450, 75, 3),
      { type: 'kiteRaider', count: 7, waveLabel: 'The Squadron!', formation: 'v', formationSpread: 2.5, weight: 0.01 },
      kitesAhead(2, 700, 0, 150, 4),
      // Closer than the others: a phone saw two of the ten, and nothing before the spiral (#2772).
      { type: 'stormPuff', count: 10, formation: 'line', formationSpread: 2.4, weight: 3, merge: true },
      { type: 'kiteRaider', count: 8, waveLabel: 'Round the Islands!', formation: 'spiral', formationSpread: 3.5, weight: 3 },
      { type: 'stormPuff', count: 9, waveLabel: 'Into the Storm!', formation: 'line', formationSpread: 3, weight: 3, merge: true },
      { type: 'kiteRaider', count: 5, formation: 'v', formationSpread: 2.5 },
      kitesAhead(3, 700, 0, 75, 2),
      { type: 'kiteRaider', count: 5, waveLabel: 'The Whole Harbour!', formation: 'ring', formationSpread: 3, weight: 2 },
      kitesAhead(2, 700, 0, -75),
      { type: 'stormPuff', count: 8, formation: 'line', formationSpread: 3, weight: 2 },
      { type: 'stormPuff', count: 9, formation: 'ring', formationSpread: 3 },
      kitesAhead(3, 700, 0, 75, 2),
      { type: 'kiteRaider', count: 7, formation: 'v', formationSpread: 2.5, weight: 2 },
      { ...SKY_MANTAS, waveLabel: 'Sky Mantas!' },
      { type: 'stormPuff', count: 6, formation: 'ring', formationSpread: 3, merge: true },
      { ...SKY_MANTAS, weight: 12 },
    ],
    boss: 'stormRoc',
  }),
    // Straight ahead of the rider, for the seconds between waves that ran dry (#2618); more of them for a phone's (#2772), some moved out of the waves it sees little of (#2862).
    [[1], kitesAhead(2, 900, 450, 75)], [[3], kitesAhead(2, 700, 0, 150)], [[4], kitesAhead(4, 700, 0, 225)],
    [[10], onLook('kiteRaider', 'v', 0.8, 2, 250, -60, 200)], [[11], kitesAhead(3, 900, 0, -150)], [[20, 22], kitesAhead(2)],
    // Down the drop into the cloud deck, then on the run west to the weathercock: both ran dry on an upright screen (#3242), and for a
    // beginner, whose car is in the drop a second sooner: the high row is over its foot, the one wide left round the turn west (#3275).
    [[13], onLook('kiteRaider', 'v', 0.8, 2, 250, 0, -350)], [[13], onLook('kiteRaider', 'v', 0.8, 2, 600, 0, -200)], [[14], onLook('kiteRaider', 'v', 0.8, 3, 600, 0, -200)],
    [[14], onLook('kiteRaider', 'v', 1.2, 3, 900, -300, 300)], [[16], onLook('kiteRaider', 'v', 1.2, 2, 450, -600, 200)],
    [[17], kitesAhead(2)], [[18], kitesAhead(2)], [[32], kitesAhead(1, 900, 0, 75)], [[18], kitesAhead(3, 450, 0, 100)],
    // An upright phone's view down the helix to the Fortress (#2694), the first three off the look, where the helix turns to; the far pair stays under the fight's own, so they never bunch.
    // One far kite at 32 s and one at 36 s outlast the near ones, so a phone has something at 34.3 and 38.3 s (#3307)
    [[35], kitesAhead(3, 500, -300, 0)], [[36], kitesAhead(1, 900, 0, 75)], [[36], kitesAhead(2, 500, 0, 150)],
    [[37], kitesAhead(2)],
    [[39], { ...fortressPair(-450), count: 1 }],
    // Above the core and nearer than the Fortress's beams, which hide every other kite once it fills the view: a beginner had only the core to shoot (#3334).
    [[50, 54, 57], kitesAhead(1, 180, 50, 90)],
    [[44, 48], { ...fortressPair(-340, 3), releasedBy: 'fortress:launch' }],
    [[41], { ...fortressPair(360), releasedBy: 'fortress:wing-gem-r' }],
    [[41], { ...fortressPair(-220), releasedBy: 'fortress:wing-gem-l' }]),
  // Crosswind (#1398): a gust on the lift, one over the islands out of the cloud deck, one at the airtime hill; none in
  // the storm in the cloud deck (16–17 s) or the Kite Fortress's fight.
  crosswind: [
    { start: 5, end: 10, dir: 1, strength: 0.8 },
    { start: 18, end: 22, dir: -1, strength: 1 },
    { start: 26, end: 29, dir: 1, strength: 1 },
  ],
  champion: true,
  starThresholds: STAR_SHARES,
  // Slip the Moorings (#1399): the airship at the mast, shot free over the helix. The clouds part as the car lands the
  // jump gap (#1400): the rest of the ride hangs over the world below.
  mechanics: { moorings: true, cloudParting: true, encore: true },
  environment: {},
}
