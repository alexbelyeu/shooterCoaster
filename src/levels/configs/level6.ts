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
/**
 * After the opening's own rows (#2515, the roster's): over the climb to the Flame, into the dark cave and out to Alaska (18 and 19 s, enough to last a phone from
 * 19.9 s until the lanternflies land, #3307), off the drop, by
 * the champion (26 s: over his head, where neither he nor the Shield's walls hide them, #3274), over the climb out of the pit and round the helix's pan onto the Medusa from 33 s (a row lands 1.4 to 2 s after its second,
 * #2541, one dust at a time, so a lone row is shot as it lands and an iPad needs the next one landing behind it, #3178), and in the
 * fight either side of her head, clear of her curls and mostly further off than her snakes, so some are left when the last of a set
 * is shot (#2950). Before the Medusa the car turns left at ~50 degrees a second, so the rows from 36 to 39 s hang well left of the look
 * for an upright phone to turn onto them, the leftmost landing first (#3209). The rows
 * before 42 s, `QUICK_DUST` and the waves hold 160 pests together: another number re-rolls where the fight's rows land. Each row starts with its seconds.
 */
const HUNG_DUST = ([
  [[2], 2, 1000, 0, 180],
  [[7], 2, 900, 200, 160],
  [[8], 2, 900, -100, 100],
  [[12], 3, 700, -100, 1],
  [[17], 1, 900, -250, 200],
  [[18], 2, 900, -150, 225],
  [[19], 3, 800, 130, 150],
  [[26], 1, 800, -100, 240],
  [[29, 31], 1, 700, -70, 60],
  [[33], 2, 900, 0, 100],
  [[34], 2, 900, -150, 100],
  [[35], 3, 700, -150, 160],
  [[36], 2, 800, -690, 160],
  [[37], 2, 700, -450, 160],
  [[37], 1, 900, -520, 160],
  [[38], 3, 900, -550, 160],
  [[39, 38], 1, 900, -370, 160],
  [[42], 3, 1200, 0, 400],
  [[44], 2, 900, 750, 350],
  [[47], 1, 1000, -300, 420],
] satisfies [number[], ...Parameters<typeof hungDust>][]).map(([seconds, ...row]): [number[], PacedWave] => [seconds, hungDust(...row)])

/**
 * For a player at four hits a second (#3368): dust where they had shot the rest, from the climb to the Flame to the turn onto
 * the Medusa. It came from pests no rider saw in time (three of the pack's and the crash pads' rats, two perched dusts, the cave
 * wall's two) and the crowds of 13 to 18 s. 33 lanternflies, not 32 or 31: fewer regroup the swarm and empty 18 to 20 s.
 */
const QUICK_DUST = ([
  [2, 2, 900, 0, 120],
  [6, 1, 900, 0, 120],
  [7, 1, 600, 0, 160],
  [13, 1, 700, -100, 1],
  [12, 1, 900, -100, 1],
  [21, 2, 900, 0, 120],
  [29, 2, 800, 0, 100],
  [30, 2, 700, 0, 100],
  [34, 1, 900, -250, 160],
  [35, 1, 900, -400, 160],
] satisfies [number, ...Parameters<typeof hungDust>][]).map(([at, ...row]): [number[], PacedWave] => [[at], hungDust(...row)])

export const level6: LevelConfig = {
  id: 'level6',
  name: 'Climbing Gym',
  description: "Spare the climbers, shoot Medusa's snakes",
  nightDescription: 'Somebody hung up a mirror ball',
  order: 6,
  biome: 'gym',
  // The pests (the 41 of `HUNG_DUST`, the 14 of `QUICK_DUST`, 3 rats and 5 dust bunnies of her stare and the V8’s 6 rats included) + the Medusa’s eight snakes and reward (bossSpecs.ts)
  // + 13 climbers saved at 25 (belay duty, #1391, `BELAY.saveBonus`) + the catch (#1393, `THE_CATCH`) = 3800, + tricks = 4360, + the encore's prizes (#2695) = 4480, + the champion (#2655) = 4600
  maxScore: 53 * 15 + (33 + 41 + 14 + STARE_DUST) * 12 + (19 + 6 + STARE_RATS) * 18 + 4 * 15 + 8 * 50 + 500 + 13 * 25 + 16 * 35 + THE_CATCH.score + ENCORE_POINTS + CHAMPION.score,
  message: 'You sent the Climbing Gym!',
  nextLevel: 'level7',
  // Authored from Alex's blockout (#514), the ride rebuilt from the ride kit's storyboard (#700, `gymTrack.ts`).
  // Every enemy is a gym pest: no birds indoors (#664). Climbers are bystanders (#518): the first wave brings some, to
  // teach the don't-shoot rule from the start.
  // The opening (#2515): the seven first roster rows hang dust in the Arch, past it, and where the turn out of it and the climb look, so
  // both sizes always have something to shoot. Two rows hang far down the first straight (#3209): a player who
  // shoots the nearest first still has them as an upright phone reaches the turn. An enemy takes three of the run's random draws whatever its wave, so with the
  // dust before the rats kept at 33 every later wave keeps its seeded places; the weights before them are seconds.
  // The waves follow the storyboard (#768): dust from
  // 7 s round the Flame's top and up in its fire's updraft (#945, the gym's `perch`), in sight on the climb to it and all
  // through the roll across it, two rows hung over the roll at 8 and 9 s, two hung past it at 6 s and the rest from 7 to 10 s where a phone looks over its lip (#2862, thinned of those no phone turned to, #3209; #2205: perched pests are out of sight from the station, so a
  // car still there at 10 s, as in the smoke's ride shot, had two far ones to shoot), rats in the
  // Training Area's dark cave (11 s, as the last of the dust is shot) and on the mats after it,
  // 13 so some are still ahead on the U-turn out of the cave (#1038, #1039), nine lanternflies at 15 s on
  // the cave's roof the car rides under, seven of them at once so the banner has a swarm under it (#2127), then the
  // lanternflies (#575), 33 of them from 16 s (#1187; `QUICK_DUST`),
  // their swarm in groups landing one after another, the first two six strong (#2127),
  // the first on the cave's roof as the scouts are shot, then on the Starr the car looks at on
  // its way out of the cave, then on the Alaska walls beside the climbing car, each where the
  // rider looks as it lands (`placeWallSwarm`), then on the roof the car looks up into as it rolls over the top (#948),
  // the last ones on the Starr and the Shield the car looks at from the Shield's top and on the auto belay's fall
  // (#957), six more from 22 s in two groups between the swarm's (#1187: the climb had a second and a half with
  // nothing to shoot; #2141: a second earlier, so the swarm's last are still being shot), and the pack
  // on the way down into the pit, from 25 s, as the last lanternflies are shot (#1033), two rats side by side (the rest landed out of view, #3368),
  // two lanternflies with them at 25.5 s (four until #3209: they hung bunched across the hall as specks) and three at 32.5 s as the car drops off the Shield (#2296, #2260; five of the
  // pack's rats went to them), either side of the champion (#2655): he hides the Shield's wall from 28 s, and those that
  // landed there with the swarm's last outlived the drop and hung bunched behind the whole boss fight. Then four more rats at 33 s as the car turns up out of the pit, sitting on
  // the pit's crash pads (#1394: shoot a pad's buckle and its rats fly, `crashPads.ts`), and dust hung ahead over the climb out and round the helix
  // (`HUNG_DUST`, #2416; `up` is truthy so a row hangs: 0 would leave it on the floor, so the two rows on the look carry a small `up`).
  // Shoot the V2 sign and the V8 way round (#702) brings its own rats (#720): from 19 s, once the sign is shot (it can be
  // until the car reaches it, ~20 s), six line the branch ahead (ridden 20.2–22.5 s), and only that run meets them; they were twelve, most of them
  // specks on a phone, until the dust of 18 and 19 s hung nearer (#2862).
  // A skill again (#1059): the dust and the rats come a few at a time (the perch's four in two, the mats' 13 in two),
  // spread twice to three times as wide, as do the lanternflies' groups, and they leave if not shot in time (`DUST_DRAUGHT`,
  // `MAT_DIVE`), so a missed one is a lost score.
  // Belay duty (#1391, `combat/belay.ts`): a pest that lands near a climber goes for them instead, a save if shot in time
  // and a whipper if not (the first warns, a later one costs the combo); climbers come with the start's dust, the mats' rats,
  // the lanternflies landing on Alaska beside the climbing car (23 s) and the pack.
  // Her stare lets `STARE_WAVES` loose as her eyes open (#1892): the stone catches them where they land, one hit each. They wait
  // from her fight's first second.
  ...withWavesAt(paceLevel({
    waves: [
      { type: 'dustBunny', count: 4, waveLabel: 'Chalk Dust!', weight: 0.01, formationSpread: 2, bystanders: { type: 'climber', count: 4 } },
      hungDust(2, 560, 0, 90, 0.01),
      hungDust(3, 1350, 0, 140, 0.01),
      hungDust(2, 1500, 60, 330),
      hungDust(3, 500, 300, 150, 2),
      hungDust(3, 700, 0, 160),
      hungDust(3, 700, 0, 160),
      { ...hungDust(1, 700, 0, 160), waveLabel: 'Dust Bunnies!' },
      onLook('dustBunny', 'line', 3, 1, 900, 135, 60),
      { type: 'dustBunny', count: 2, perch: true, weight: 0.01 },
      hungDust(1, 500, 135, 150),
      hungDust(3, 500, 0, 150, 0.01),
      hungDust(1, 500, -80, 200),
      { type: 'dustBunny', count: 2, perch: true, weight: 0.01 },
      hungDust(1, 900, -150, 100, 0.01),
      hungDust(1, 700, -150, 160, 2),
      { type: 'rat', count: 7, waveLabel: 'Rats on the Mats!', weight: 2, formationSpread: 3, bystanders: { type: 'climber', count: 3 } },
      { type: 'rat', count: 6, weight: 2, formationSpread: 3 },
      { type: 'lanternfly', count: 9, formationSpread: 3, swarmLead: [7] },
      { type: 'lanternfly', count: 33, waveLabel: 'Lanternflies!', weight: 6, formationSpread: 3.2, swarmLead: [6, 12] },
      { type: 'lanternfly', count: 6, weight: 3, formationSpread: 2, bystanders: { type: 'climber', count: 3 } },
      { type: 'rat', count: 2, waveLabel: 'The Pack!', weight: 0.5, formationSpread: 1, bystanders: { type: 'climber', count: 3 } },
      { type: 'lanternfly', count: 2, weight: 7, formationSpread: 4.5 },
      { type: 'lanternfly', count: 3, weight: 0.5, formationSpread: 4.5 },
      { type: 'rat', count: 4, waveLabel: 'Crash Pads!', weight: 12, formationSpread: 3, pads: 4 },
    ],
    boss: 'medusa',
    branch: { type: 'rat', count: 6, waveLabel: 'Pad Rats!', at: 19 },
  }), ...HUNG_DUST, ...STARE_WAVES, ...QUICK_DUST),
  mechanics: { encore: true },
  champion: true,
  starThresholds: STAR_SHARES,
  environment: {},
}
