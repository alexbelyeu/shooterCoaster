import type { FormationOrigin, LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES } from '../scoring'
import { over, withWavesAt } from './shared'

/** Level 9's sky mantas (#1344): a line rising out of the hole in the clouds (its entry comes up out of the floor) beside and
 *  well under the track, over the drop, gliding there spread wide. */
const SKY_MANTAS = { type: 'skyManta', count: 5, formation: 'line', ...over(600, -180, -150, 3) } as const

/** The Kite Fortress's raiders (#2460): the right sail's pair flies over it, the left's and its hangar's under it, clear of its lanterns and core. */
const FORTRESS_PAIR = { type: 'kiteRaider', count: 2, formation: 'line', formationSpread: 5 } as const

/** Puffs and kites straight ahead of the rider, in an upright phone's frame too. */
const AHEAD = { ahead: 450, side: 0, up: 40, onLook: true } as const
const puffsAhead = (count: number, at: Partial<FormationOrigin> = {}): PacedWave => ({ type: 'stormPuff', count, formation: 'line', formationSpread: 3, formationOrigin: { ...AHEAD, ...at } })
const kitesAhead = (count: number, at: Partial<FormationOrigin> = {}): PacedWave => ({ type: 'kiteRaider', count, formation: 'v', formationSpread: 2, formationOrigin: { ...AHEAD, ...at } })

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
      { type: 'stormPuff', count: 8, waveLabel: 'Storm Puffs!', formation: 'ring', formationSpread: 3, weight: 3 },
      { type: 'kiteRaider', count: 9, waveLabel: 'The Squadron!', formation: 'v', formationSpread: 2.5, weight: 4 },
      // Closer than the others: a phone saw two of the ten, and nothing before the spiral (#2772).
      { type: 'stormPuff', count: 10, formation: 'line', formationSpread: 2.4, weight: 3, merge: true },
      { type: 'kiteRaider', count: 15, waveLabel: 'Round the Islands!', formation: 'spiral', formationSpread: 3.5, weight: 3 },
      { type: 'stormPuff', count: 12, waveLabel: 'Into the Storm!', formation: 'line', formationSpread: 3, weight: 3, merge: true },
      { type: 'kiteRaider', count: 7, formation: 'v', formationSpread: 2.5 },
      { ...kitesAhead(3, { ahead: 700, up: 75 }), weight: 2 },
      { type: 'kiteRaider', count: 7, waveLabel: 'The Whole Harbour!', formation: 'ring', formationSpread: 3, weight: 2 },
      kitesAhead(2, { ahead: 700, up: -75 }),
      { type: 'stormPuff', count: 8, formation: 'line', formationSpread: 3, weight: 2 },
      { type: 'stormPuff', count: 9, formation: 'ring', formationSpread: 3 },
      { ...kitesAhead(3, { ahead: 700, up: 75 }), weight: 2 },
      { type: 'kiteRaider', count: 9, formation: 'v', formationSpread: 2.5, weight: 2 },
      { ...SKY_MANTAS, waveLabel: 'Sky Mantas!' },
      { type: 'stormPuff', count: 6, formation: 'ring', formationSpread: 3, merge: true },
      { ...SKY_MANTAS, weight: 12 },
    ],
    boss: 'stormRoc',
  }),
    // Straight ahead of the rider, for the seconds between waves that ran dry (#2618); more of them for a phone's (#2772), some moved out of the waves it sees little of (#2862).
    [[1, 2], puffsAhead(2, { ahead: 900, side: 450, up: 75 })], [[3], puffsAhead(2, { ahead: 700, up: 150 })], [[4], puffsAhead(3, { ahead: 700, up: 225 })], [[5], puffsAhead(2, { ahead: 700, up: 150 })],
    [[10], kitesAhead(2)], [[11], kitesAhead(3, { ahead: 900, up: -150 })], [[18, 20], kitesAhead(3)], [[22], kitesAhead(2)],
    // An upright phone's view down the helix to the Fortress (#2694), the first three off the look, where the helix turns to; the far pair stays under the fight's own, so they never bunch.
    [[35], kitesAhead(3, { ahead: 500, side: -300, up: 0 })], [[36], kitesAhead(2, { ahead: 500, up: 150 })],
    [[37], kitesAhead(2)],
    [[39], { ...FORTRESS_PAIR, formationOrigin: { ahead: 1250, side: 0, up: -450, onLook: true } }],
    [[44, 48], { ...FORTRESS_PAIR, formationSpread: 3, formationOrigin: { ahead: 1250, side: 0, up: -340, onLook: true }, releasedBy: 'fortress:launch' }],
    [[41], { ...FORTRESS_PAIR, formationOrigin: { ahead: 1250, side: 0, up: 360, onLook: true }, releasedBy: 'fortress:wing-gem-r' }],
    [[41], { ...FORTRESS_PAIR, formationOrigin: { ahead: 1250, side: 0, up: -220, onLook: true }, releasedBy: 'fortress:wing-gem-l' }]),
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
