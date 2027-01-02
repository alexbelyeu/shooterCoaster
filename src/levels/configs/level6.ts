import type { LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES, THE_CATCH } from '../scoring'
import { STONE_GAZE } from '@/combat/stoneGaze'
import { onLook, withWavesAt } from './shared'

/**
 * Level 6's pests let loose by the Medusa's stare (#1892), each `formationOrigin` from where the car is as her eyes open: a line of
 * rats on the pit floor left of the rails, as near the car as the floor shows while she holds the view, clear of the combo ring (her
 * dais hides the floor behind it, #1900), and a row of dust in the air between the car and her, nearer than her snakes, so the
 * rider meets stone pests on the way to breaking the stare (#2260).
 */
const STARE_RATS = 3
const STARE_DUST = 5
/**
 * Drawn this much larger, spaced wider to match (#1904): her stare holds the view ~850 units out, where a rat at its own size is
 * a ten-pixel fleck that reads as rubble on the pit floor. Their hit spheres grow with them.
 */
const STARE_RAT_LOOK = { scale: 3, formationSpread: 1.5 }
const STARE_WAVES = [
  [[41], { type: 'rat', count: STARE_RATS, formation: 'line', formationOrigin: { ahead: 780, side: -420, up: 0 }, releasedBy: STONE_GAZE.event, ...STARE_RAT_LOOK }],
  [[41], { type: 'dustBunny', count: STARE_DUST, formation: 'line', formationOrigin: { ahead: 500, side: 0, up: -50 }, releasedBy: STONE_GAZE.event, scale: 1.6, formationSpread: 1.8 }],
] satisfies [number[], PacedWave][]
/**
 * Level 6's dust hung in the air where an upright phone looks with nothing else to shoot (#2416): `count` in a row, then how far
 * ahead along the rider's look, and to the side of and above the eye.
 */
const hungDust = (count: number, ahead: number, side: number, up: number, weight?: number): PacedWave => (
  { ...onLook('dustBunny', 'line', 1.5, count, ahead, side, up, weight), scale: 1.6 }
)
/** Units between the dusts of one of `HUNG_DUST`'s rows. */
const ABREAST = 135
/**
 * The dust between the waves: seconds, count, ahead, side, up. A player at four hits a second clears a dust every quarter second
 * (#3368), so a row's dusts are waves of one that land together, 1.4 to 2 s after their second: in one wave they land up to 0.6 s apart and
 * leave them with one at a time. A `strung` row is one wave all the same: waves start on whole seconds, so its last dust, landing 0.6 s after
 * its first, is what fills the gap before the next second's (#3405). No row stands at 22 to 25 s, nor at 28: on the climb over the Shield, at the champion and in the drop
 * the camera turns from it before it lands or a wall hides it, so the lanternflies hold those seconds; the row at 32 s hangs right, where the car turns next.
 * In the dark cave a row hangs low (`up` 1). The one at 26 s hangs over the champion's head, where neither he nor the Shield's walls hide it (#3274).
 * Before the Medusa the car turns left at ~50 degrees a second, so the rows from 36 to 39 s hang well left of the look for an upright
 * phone to turn onto them (#3209); the last at 39 s hangs further left still, in sight after the first, just before the Medusa (#3405). The rows before 42 s and the waves hold 160 pests together, the most the 4-a-second test allows:
 * another number, or another order, re-rolls where the swarm and the fight's rows land.
 * The rows at 3 and 8 s hang to the sides they do so as not to cross a neighbour's in one aim-assist circle as the car turns: the
 * `pacing` smoke allows four there in 5 of the run's 59 seconds, and the lanternflies take 4 (#3398).
 */
const HUNG_DUST = ([
  [1, 3, 500, 300, 150],
  [2, 2, 1000, 0, 180],
  [2, 2, 900, 0, 120],
  [3, 2, 700, 200, 160],
  [5, 3, 900, 0, 160, true],
  [6, 2, 900, -150, 120],
  [6, 1, 900, 50, 210],
  [7, 2, 900, 200, 160],
  [7, 1, 600, 0, 160],
  [8, 1, 500, 0, 150],
  [8, 2, 900, 150, 100],
  [9, 3, 800, -250, 160],
  [10, 2, 600, 300, 120],
  [11, 1, 800, -100, 1],
  [12, 1, 700, -100, 1],
  [13, 2, 700, 0, 1],
  [18, 2, 900, -150, 225],
  [19, 2, 800, 130, 150],
  [20, 1, 900, 0, 120],
  [26, 2, 800, -100, 240, true],
  [27, 2, 600, 0, -100],
  [29, 2, 800, 0, 100],
  [30, 1, 700, 0, 100],
  [31, 2, 700, -70, 60, true],
  [32, 2, 750, 600, 160],
  [33, 2, 700, 0, 130, true],
  [34, 3, 900, -150, 100, true],
  [35, 3, 700, -150, 160],
  [36, 3, 800, -690, 160],
  [37, 2, 700, -450, 160],
  [37, 1, 900, -520, 160],
  [38, 3, 900, -400, 160],
  [39, 1, 900, -370, 160],
  [39, 1, 900, -540, 160],
  [21, 2, 900, 0, 120, true],
] satisfies [at: number, count: number, ahead: number, side: number, up: number, strung?: boolean][]).flatMap(([at, count, ahead, side, up, strung]) => (
  strung
    ? [[[at], hungDust(count, ahead, side, up)] satisfies [number[], PacedWave]]
    : Array.from({ length: count }, (_, i): [number[], PacedWave] => [[at], hungDust(1, ahead, side + (i - (count - 1) / 2) * ABREAST, up)])
))
/**
 * In the fight, either side of her head, clear of her curls and mostly further off than her snakes, so some are left when the last of a set is shot (#2950); the
 * first row hangs left, off a far lanternfly it bunched with (#3398).
 */
const FIGHT_DUST = ([
  [42, 3, 1200, -250, 400],
  [44, 2, 900, 750, 350],
  [47, 1, 1000, -300, 420],
] satisfies [number, ...Parameters<typeof hungDust>][]).map(([at, ...row]): [number[], PacedWave] => [[at], hungDust(...row)])

/** Two more for the ends of her lulls (#3405), listed after `STARE_WAVES` so as not to re-roll where those land. */
const LATE_DUST = [
  [[44], hungDust(1, 1100, -250, 400)],
  [[48], hungDust(1, 1000, 300, 420)],
] satisfies [number[], PacedWave][]

export const level6: LevelConfig = {
  id: 'level6',
  name: 'Climbing Gym',
  description: "Spare the climbers, shoot Medusa's snakes",
  nightDescription: 'Somebody hung up a mirror ball',
  order: 6,
  biome: 'gym',
  // The pests (the 75 hung between the waves and in the fight, 3 rats and 5 dust bunnies of her stare and the V8’s 6 rats included) + the Medusa’s eight snakes and reward (bossSpecs.ts)
  // + 13 climbers saved at 25 (belay duty, #1391, `BELAY.saveBonus`) + the catch (#1393, `THE_CATCH`) = 3836, + tricks = 4396, + the encore's prizes (#2695) = 4516, + the champion (#2655) = 4636
  maxScore: 46 * 15 + (19 + 75 + STARE_DUST) * 12 + (22 + 6 + STARE_RATS) * 18 + 5 * 15 + 8 * 50 + 500 + 13 * 25 + 16 * 35 + THE_CATCH.score + ENCORE_POINTS + CHAMPION.score,
  message: 'You sent the Climbing Gym!',
  nextLevel: 'level7',
  // Authored from Alex's blockout (#514), the ride rebuilt from the ride kit's storyboard (#700, `gymTrack.ts`).
  // Every enemy is a gym pest: no birds indoors (#664). Climbers are bystanders (#518): the first wave brings some, to
  // teach the don't-shoot rule from the start.
  // The opening (#2515): the first four waves hang dust in the Arch and past it, and `HUNG_DUST` carries on up the climb. An enemy takes
  // three of the run's random draws whatever its wave, so a changed count re-rolls the places of every later one.
  // The waves follow the storyboard (#768): dust from 7 s round the Flame's top and up in its fire's updraft (#945, the gym's `perch`),
  // in sight on the climb to it and all through the roll across it; rats in the Training Area's dark cave (11 s) and on the mats
  // after it, some still ahead on the U-turn out of the cave (#1038, #1039); seven lanternflies at 15 s on the cave's roof the car
  // rides under, all at once so the banner has a swarm under it (#2127); then the lanternflies (#575), 33 of them from 16 s (32 or 31
  // regroup and empty 18 to 20 s, #3368), in groups landing one after another, the first two six strong (#2127): on the cave's
  // roof, on the Starr the car looks at on its way out, on the Alaska walls beside the climbing car, each where the rider looks as it
  // lands (`placeWallSwarm`), on the roof the car looks up into as it rolls over the top (#948), and the last on the Starr and the
  // Shield seen from the Shield's top and on the auto belay's fall (#957). Four more from 23 s, one from 24 s and one from 25 s land between the swarm's
  // (#1187), either side of the champion (#2655). The pack comes at 30 s, onto the floor the car pulls up out of the drop to face: at 25 s
  // nobody saw it land (#3368). Then five rats at 33 s sit on the pit's crash pads as the car turns up out of the pit (#1394: shoot a
  // pad's buckle and its rats fly, `crashPads.ts`).
  // Shoot the V2 sign and the V8 way round (#702) brings its own rats (#720): from 19 s, once the sign is shot (it can be
  // until the car reaches it, ~20 s), six line the branch ahead (ridden 20.2–22.5 s), and only that run meets them; they were twelve, most of them
  // specks on a phone, until the dust of 18 and 19 s hung nearer (#2862).
  // A skill again (#1059): the dust and the rats come a few at a time (the mats' 13 in two),
  // spread twice to three times as wide, as do the lanternflies' groups, and they leave if not shot in time (`DUST_DRAUGHT`,
  // `MAT_DIVE`), so a missed one is a lost score.
  // Belay duty (#1391, `combat/belay.ts`): a pest that lands near a climber goes for them instead, a save if shot in time
  // and a whipper if not (the first warns, a later one costs the combo); climbers come with the start's dust, the mats' rats,
  // the lanternflies landing on Alaska beside the climbing car (23 s) and by the champion (25 s).
  // Her stare lets `STARE_WAVES` loose as her eyes open (#1892): the stone catches them where they land, one hit each. They wait
  // from her fight's first second.
  ...withWavesAt(paceLevel({
    waves: [
      { type: 'dustBunny', count: 4, waveLabel: 'Chalk Dust!', weight: 0.01, formationSpread: 2, bystanders: { type: 'climber', count: 4 } },
      hungDust(2, 560, 0, 90, 0.01),
      hungDust(4, 1350, 0, 140, 0.01),
      hungDust(2, 1400, 60, 300, 5),
      { ...hungDust(1, 700, 0, 160), waveLabel: 'Dust Bunnies!' },
      onLook('dustBunny', 'line', 3, 1, 900, 135, 60),
      { type: 'dustBunny', count: 2, perch: true, weight: 0.01 },
      hungDust(1, 500, 135, 150),
      hungDust(1, 500, -80, 200),
      hungDust(1, 700, -150, 160, 2),
      { type: 'rat', count: 6, waveLabel: 'Rats on the Mats!', weight: 2, formationSpread: 3, bystanders: { type: 'climber', count: 3 } },
      { type: 'rat', count: 7, weight: 2, formationSpread: 3 },
      { type: 'lanternfly', count: 7, formationSpread: 3, swarmLead: [7] },
      { type: 'lanternfly', count: 33, waveLabel: 'Lanternflies!', weight: 7, formationSpread: 3.2, swarmLead: [6, 12] },
      { type: 'lanternfly', count: 4, weight: 0.75, formationSpread: 2, bystanders: { type: 'climber', count: 3 } },
      { type: 'lanternfly', count: 1, weight: 0.75, formationSpread: 4.5 },
      { type: 'lanternfly', count: 1, weight: 5, formationSpread: 4.5, bystanders: { type: 'climber', count: 3 } },
      { type: 'rat', count: 4, waveLabel: 'The Pack!', weight: 3.5, formationSpread: 3 },
      { type: 'rat', count: 5, waveLabel: 'Crash Pads!', weight: 12, formationSpread: 3, pads: 5 },
    ],
    boss: 'medusa',
    branch: { type: 'rat', count: 6, waveLabel: 'Pad Rats!', at: 19 },
  }), ...HUNG_DUST, ...FIGHT_DUST, ...STARE_WAVES, ...LATE_DUST),
  mechanics: { encore: true },
  champion: true,
  starThresholds: STAR_SHARES,
  environment: {},
}
