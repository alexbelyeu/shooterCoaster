import type { LevelConfig } from '@/types/level'
import { paceLevel } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

/** A V of crows flying in over the track. */
const crowV = (count: number, formationSpread: number) => ({ type: 'crow', count, formation: 'v', formationSpread }) as const

/** One crow on the rider's look, for the seconds a player at four hits a second had shot everything (#3369). */
const loneCrow = (ahead: number, side: number, up: number) => onLook('crow', 'line', 1, 1, ahead, side, up)

/** Crows straight ahead of the rider, or to the side, in an upright phone's frame too (#2862): between the waves, where it had one thing to shoot or none. */
const crowsAhead = (count: number, up = 150, ahead = 700, side = 0) => onLook('crow', 'v', 3, count, ahead, side, up)

export const level2: LevelConfig = {
  id: 'level2',
  name: 'Desert',
  description: 'Sand full of scorpions',
  nightDescription: 'Hit a falling star, if you can',
  order: 2,
  biome: 'desert',
  maxScore: 34 * 20 + 157 * 15 + 7 * 15 + 4 * 20 + 2 * 60 + 4 * 40 + 400 + 16 * 35 + ENCORE_POINTS + CHAMPION.score, // 3220 (7 sand wakes unearthed, 4 scorpions buried) + the Giant Scorpion's claws, tail segments and reward (bossSpecs.ts) = 3900, + tricks = 4460, + the encore's prizes (#2686) = 4580, + the champion = 4700
  message: 'Ready for this one?',
  nextLevel: 'level3',
  // The ride kit's dark ride (#864, `desertTrack.ts`): a lift hill, the drop into the Pyramid, a jump gap between mesas.
  ...withWavesAt(paceLevel({
    // Weights are seconds (45 over the wave span). Two scorpion packs so the straight run to the lift doesn't put all of
    // them in view (#864: draws); up the lift hill, crows bursting off the avenue of colossi (`colossi.ts`, #2415), each
    // ring's centre where the car sees a king's head: between the gate's pair (0 s), round the bowed king (2 s) and the last
    // (4 s), each out before the car is past the one before; then a V (7 s) holds the sky to the crest (#1130); a small second pack on the
    // sand before the door (9 s, in view over the drop: a big one is still there as the rider reaches the door, in line
    // with the passage), and three on the passage's floor in the dark at 12, 13 and 15 s (in the sun mirror's beam when the
    // rider has shot it on the drop, #1362), the first standing inside the
    // doorway as the drop reaches it (the passage is straight and narrow, so walkers further than the flash lights stand
    // in one aim-assist circle: `darkFloor.ts` places each wave within its reach); the sandstorm's murder in two wide Vs
    // out of the Pyramid (14 and 17 s: a V takes ~2 s to fly into view, so the first is there as the car leaves the east
    // face, #1130), More Crows over the airtime crest (22 s);
    // then small trackside scorpion packs (23, 26 and 29 s) between wide crow Vs (25 and 28 s). The Giant Scorpion comes
    // at 34 s: its claws and tail across the flats' slalom, then it ploughs on under the sand, its stinger up to be shot at (#2354, #2424, #2910), and that falls only in the sinkhole
    // that opens beside the final lift (#1365, `scorpionSinkhole.ts`), or, missed there, opens again ahead (#2335), the run ending 2 s after the kill (`endsRun`, #2012); a
    // small V of crows, 2 s from sight, fills the drop out of the esses (27 s) and the boss's tell (30 and 31 s, #2509, #3208; one of them at eye height, where the look pitches down the drop and leaves the others over the frame), then small rows on the rider's look at 37, 38, 42 and 45 s and
    // close Vs at 44 and 47 s carry the fight (#2322, #2424; in sight from 45.5 s, as its claw leaves an upright phone's frame, #3105), and pairs at 49, 51, 54 and 56 s fly for a rider who hasn't beaten it by then (#3093).
    // From 38 s threes come in from beyond the scorpion (#3139): the nearest thing is what the rider shoots, so more of them hold its fall back (#3141).
    // None is due between 36 and 38 s: by night the rider needs every shot then for its tail, or the sky stays dark and one picture holds for 5 s (#3208).
    // #1059 (skill): more come than a player can shoot, and they don't wait. Crows fly off (`CROW_FLEE`) and scorpions
    // burrow (`SAND_BURROW`) unscored soon after the rider sees them, so a missed one is a lost score, and every wave
    // stands wide (`formationSpread`) so a shot takes aim, not a sweep down one clump.
    // #2862: an upright phone sees few of the wide Vs, so many of their crows fly in on the
    // rider's look instead (`crowsAhead`), a second or two before the ride would run dry (one is shootable 1.4 to 2 s after its second).
    // #3151: more of the Vs' crows fly there at 3, 4 and 5 s (in the gap of sky right of the bowed king), 7, 12 and 13 s (down the
    // passage; the pair at 12 starts far off, so it is shot last), and 17, 19 and 21 s. With 12 in the last V the crows left over delay the boss's fall
    // on a desktop. One each at 24 and 26 s is there as the sun scarab falls, fast or slowly shot (#3330).
    // #3307: two of the four at 1 s come at 0, to last a phone until the king's ring, and one at 25 s hangs at eye height, where the look pitches down off the airtime crest and the V is over the frame (26.8 s).
    // #1361: the two packs on the open sand, at the station and before the door, send some of theirs as sand wakes
    // (`wakes`), furrows ploughing in to their slots to be shot at the head before they surface.
    // #1364: the esses' second pack crosses the foot of the dune slip (`slip`): shoot the cornice's crack and it buries them.
    waves: [
      // From the platform the pack is specks and wakes still under the sand, so four stand in front of the station (#2297), in an even line that leaves the rails clear.
      { type: 'scorpion', count: 5, waveLabel: 'Incoming!', formationSpread: 3.5, wakes: 4, weight: 0.01 },
      { type: 'scorpion', count: 4, formation: 'line', formationOrigin: { ahead: 500, side: 0, up: 0 }, formationSpread: 2, weight: 0.01 },
      { type: 'crow', count: 4, formation: 'ring', ...over(500, 0, 150, 0.5), weight: 0.01 },
      crowsAhead(2, 150, 900),
      crowsAhead(2, 150, 900),
      { type: 'crow', count: 5, waveLabel: 'Over the Top!', formation: 'ring', ...over(290, 80, 80, 0.7) },
      crowsAhead(1),
      { type: 'crow', count: 5, formation: 'ring', formationOrigin: { ahead: 450, side: 0, up: 60 }, weight: 0.01 },
      { ...crowsAhead(1), weight: 2 },
      crowsAhead(2),
      crowV(4, 3),
      crowsAhead(2),
      { type: 'scorpion', count: 5, waveLabel: 'Out of the Sand!', formationSpread: 5, wakes: 3, weight: 2 },
      crowsAhead(2, 0),
      { type: 'scorpion', count: 3, waveLabel: 'In the Tomb!', darkFloor: true },
      { type: 'scorpion', count: 3, darkFloor: true },
      { ...crowV(6, 6), waveLabel: 'Haboob!', weather: 'sandstorm' },
      { type: 'scorpion', count: 3, darkFloor: true },
      crowsAhead(2, 75, 500, 150),
      { ...crowV(5, 6), weight: 0.01 },
      { ...crowsAhead(2, 200, 500), weight: 2 },
      crowsAhead(1, 0, 500),
      crowsAhead(2, -75, 500),
      crowsAhead(2, -75, 500),
      { ...crowV(3, 3), waveLabel: 'More Crows!' },
      { type: 'scorpion', count: 4, formationSpread: 4, weight: 2 },
      { ...crowV(4, 5), weight: 0.01 },
      crowsAhead(1, 0, 900),
      { type: 'scorpion', count: 4, waveLabel: 'Dune Slip!', slip: true, weight: 2 },
      crowV(6, 5),
      { type: 'scorpion', count: 3, formationSpread: 4, weight: 16 },
    ],
    boss: 'giantScorpion',
    bossAt: 34,
  }), [[3], crowsAhead(2, 190, 500, 130)], [[4, 5], crowsAhead(1, 190, 500, 130)], [[7], crowsAhead(1)], [[17, 19], crowsAhead(2)], [[21], crowsAhead(2, 150, 900)], [[12], crowsAhead(2, 0, 800)], [[13], crowsAhead(2, 0, 500)], [[27], crowsAhead(2, -75, 900, 300)], [[24], crowsAhead(1, 200, 700)], [[26], crowsAhead(1, 0, 700)], [[38], crowsAhead(2)], [[42], crowsAhead(3)], [[44], crowV(3, 3)], [[45], crowsAhead(2)], [[47], crowV(2, 3)], [[49, 51, 54, 56], crowsAhead(2)], [[31], crowsAhead(1, 0, 1000)], [[30], crowsAhead(2, 400, 1300)], [[30], crowV(2, 5)], [[31], crowV(2, 5)], [[31], crowsAhead(2, 400, 1000)], [[38, 39], crowsAhead(3, 250, 1300)], [[37], crowsAhead(3, 450, 700, 300)], [[46], crowsAhead(1, 250, 1300)], [[46], crowsAhead(1)],
    // For four hits a second (#3369), paid for with the Vs and rings. Those of 23 and 24 s hang far off: a slow rider's shots at the sun scarab went to nearer ones, and it left.
    // The one at 9 s hangs beside the crest: one on the look there is left below the frame as the car tips over (11 s). Of the pair at 46 s one is near, for a phone at 47 s (#3404).
    [[11, 13, 16, 19, 20, 21, 23], loneCrow(250, 0, 0)], [[32], loneCrow(500, 130, 190)], [[1, 3, 18, 30], loneCrow(700, 200, 0)], [[17, 18, 23, 24, 29], loneCrow(700, 0, 150)],
    [[2, 16], loneCrow(500, 0, -75)], [[9], { type: 'crow', count: 1, formation: 'column', ...over(400, 150, 200, 1) }], [[1, 3, 19, 21, 27], loneCrow(900, -200, 100)], [[8, 22, 23, 26, 27, 30], loneCrow(900, 300, -75)],
    [[1, 16, 21], { type: 'crow', count: 1, formation: 'column', ...over(300, 0, 40, 1) }]),
  champion: true,
  starThresholds: STAR_SHARES,
  environment: {},
  // The haboob (#1363) rolls in ahead of the sandstorm wave; the dune slip (#1364) buries its `slip` wave's scorpions.
  mechanics: { haboob: true, duneSlip: true, encore: true },
}
