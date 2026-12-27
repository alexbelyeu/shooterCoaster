import type { LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES } from '../scoring'
import { over, withWavesAt } from './shared'

/** Level 2's first scorpions (#2297): an even line, so none stands on the rails. */
const STATION_SCORPIONS = { ahead: 500, side: 0, up: 0 } as const

/** Crows straight ahead of the rider, or to the side, in an upright phone's frame too (#2862): between the waves, where it had one thing to shoot or none. */
const crowsAhead = (count: number, ahead: number, side: number, up: number): PacedWave => (
  { type: 'crow', count, formation: 'v', formationSpread: 3, formationOrigin: { ahead, side, up, onLook: true } }
)

export const level2: LevelConfig = {
  id: 'level2',
  name: 'Desert',
  description: 'Sand full of scorpions',
  nightDescription: 'Hit a falling star, if you can',
  order: 2,
  biome: 'desert',
  maxScore: 34 * 20 + 151 * 15 + 7 * 15 + 4 * 20 + 2 * 60 + 4 * 40 + 400 + 16 * 35 + ENCORE_POINTS + CHAMPION.score, // 3130 (7 sand wakes unearthed, 4 scorpions buried) + the Giant Scorpion's claws, tail segments and reward (bossSpecs.ts) = 3810, + tricks = 4370, + the encore's prizes (#2686) = 4490, + the champion = 4610
  message: 'Ready for this one?',
  nextLevel: 'level3',
  // The ride kit's dark ride (#864, `desertTrack.ts`): a lift hill, the drop into the Pyramid, a jump gap between mesas.
  ...withWavesAt(paceLevel({
    // Weights are seconds (45 over the wave span). Two scorpion packs so the straight run to the lift doesn't put all of
    // them in view (#864: draws); up the lift hill, crows bursting off the avenue of colossi (`colossi.ts`, #2415), each
    // ring's centre where the car sees a king's head: between the gate's pair (0 s), round the bowed king (2 s) and the last
    // (4 s), each out before the car is past the one before; then a V of nine (7 s) holds the sky to the crest (#1130); a small second pack on the
    // sand before the door (9 s, in view over the drop: a big one is still there as the rider reaches the door, in line
    // with the passage), and three on the passage's floor in the dark at 12, 13 and 15 s (in the sun mirror's beam when the
    // rider has shot it on the drop, #1362), the first standing inside the
    // doorway as the drop reaches it (the passage is straight and narrow, so walkers further than the flash lights stand
    // in one aim-assist circle: `darkFloor.ts` places each wave within its reach); the sandstorm's murder in two wide Vs
    // out of the Pyramid (14 and 17 s: a V takes ~2 s to fly into view, so the first is there as the car leaves the east
    // face, #1130), More Crows over the airtime crest (22 s);
    // then small trackside scorpion packs (23, 26 and 29 s) between wide crow Vs (25 and 28 s). The Giant Scorpion comes
    // at 34 s: its claws and tail across the flats' slalom, then it ploughs on under the sand, its stinger up for a hit every 2 s (#2354, #2424), and that falls only in the sinkhole
    // that opens beside the final lift (#1365, `scorpionSinkhole.ts`), or, missed there, opens again ahead (#2335), the run ending 2 s after the kill (`endsRun`, #2012); a
    // small V of crows, 2 s from sight, fills the drop out of the esses (27 s) and the boss's tell (31 and 32 s, #2509), then one every 2 s from 39 to 47 s (the last two close together, so a phone sees them) carries the wait while it is under the sand (#2322, #2424).
    // #1059 (skill): more come than a player can shoot, and they don't wait. Crows fly off (`CROW_FLEE`) and scorpions
    // burrow (`SAND_BURROW`) unscored soon after the rider sees them, so a missed one is a lost score, and every wave
    // stands wide (`formationSpread`) so a shot takes aim, not a sweep down one clump.
    // #2862: an upright phone sees few of the wide Vs, so 26 crows of the three widest and the second ring's V fly in on the
    // rider's look instead (`crowsAhead`), a second or two before the ride would run dry (one is shootable 1.4 to 2 s after its second).
    // #1361: the two packs on the open sand, at the station and before the door, send some of theirs as sand wakes
    // (`wakes`), furrows ploughing in to their slots to be shot at the head before they surface.
    // #1364: the esses' second pack crosses the foot of the dune slip (`slip`): shoot the cornice's crack and it buries them.
    waves: [
      // From the platform the pack is specks and wakes still under the sand, so four stand in front of the station (#2297).
      { type: 'scorpion', count: 5, waveLabel: 'Incoming!', formationSpread: 3.5, wakes: 4, weight: 0.01 },
      { type: 'scorpion', count: 4, formation: 'line', formationOrigin: STATION_SCORPIONS, formationSpread: 2, weight: 0.01 },
      { type: 'crow', count: 4, formation: 'ring', ...over(500, 0, 150, 0.5), weight: 0.98 },
      crowsAhead(4, 900, 0, 150),
      { type: 'crow', count: 7, waveLabel: 'Over the Top!', formation: 'ring', ...over(290, 80, 80, 0.7) },
      crowsAhead(2, 700, 0, 150),
      { type: 'crow', count: 7, formation: 'ring', formationOrigin: { ahead: 450, side: 0, up: 60 }, weight: 0.01 },
      { ...crowsAhead(2, 700, 0, 150), weight: 1.99 },
      crowsAhead(3, 700, 0, 150),
      { type: 'crow', count: 7, formation: 'v', formationSpread: 3 },
      crowsAhead(3, 700, 0, 150),
      { type: 'scorpion', count: 5, waveLabel: 'Out of the Sand!', formationSpread: 5, wakes: 3, weight: 2 },
      crowsAhead(2, 700, 0, 0),
      { type: 'scorpion', count: 3, waveLabel: 'In the Tomb!', darkFloor: true },
      { type: 'scorpion', count: 3, darkFloor: true },
      { type: 'crow', count: 16, waveLabel: 'Haboob!', formation: 'v', formationSpread: 6, weather: 'sandstorm' },
      { type: 'scorpion', count: 3, darkFloor: true },
      crowsAhead(2, 500, 150, 75),
      { type: 'crow', count: 14, formation: 'v', formationSpread: 6, weight: 0.01 },
      { ...crowsAhead(3, 500, 0, 200), weight: 1.99 },
      crowsAhead(2, 500, 0, 0),
      crowsAhead(3, 500, 0, -75),
      crowsAhead(2, 500, 0, -75),
      { type: 'crow', count: 9, waveLabel: 'More Crows!', formation: 'v', formationSpread: 3 },
      { type: 'scorpion', count: 4, formationSpread: 4, weight: 2 },
      { type: 'crow', count: 12, formation: 'v', formationSpread: 5 },
      { type: 'scorpion', count: 4, waveLabel: 'Dune Slip!', slip: true, weight: 2 },
      { type: 'crow', count: 12, formation: 'v', formationSpread: 5 },
      { type: 'scorpion', count: 3, formationSpread: 4, weight: 16 },
    ],
    boss: 'giantScorpion',
    bossAt: 34,
  }), [[27], { ...crowsAhead(5, 900, 300, -75) }], [[39, 41, 43], { type: 'crow', count: 5, formation: 'v', formationSpread: 5 }], [[45, 47], { type: 'crow', count: 5, formation: 'v', formationSpread: 3 }], [[31], { type: 'crow', count: 3, formation: 'v', formationSpread: 5 }], [[32], { type: 'crow', count: 2, formation: 'v', formationSpread: 5 }]),
  champion: true,
  starThresholds: STAR_SHARES,
  environment: {},
  // The haboob (#1363) rolls in ahead of the sandstorm wave; the dune slip (#1364) buries its `slip` wave's scorpions.
  mechanics: { haboob: true, duneSlip: true, encore: true },
}
