import type { LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, REPAIR, STAR_SHARES } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

/**
 * A ring of drones over the street, `weight` seconds before the next wave, nearer than a ring's default 700, since further off a ring of six fits in one
 * aim-assist circle (#1059). Spread wider than the street, the hoop's sides stand in the towers, and the drones the street shows stand far apart; a narrower
 * hoop lines the rings up down the middle of the street, one behind the next, four to seven in one circle at a time.
 * The ones of three fill the second the last ring is shot and the next is still flying in (#2104): a formation takes ~1.5 s to fly into view.
 */
const near = (count: number, ahead: number, side: number, up: number, spread: number, weight?: number, waveLabel?: string): PacedWave => (
  { type: 'hoverDrone', formation: 'ring', count, weight, waveLabel, ...over(ahead, side, up, spread) }
)
/**
 * A `near` ring that hunts with a spotter. Down the first drop and under the highway (16–24 s) each is hung for its stretch (#2508): over the car's own street,
 * high enough that neither the towers nor the deck of the lift hides it, and as tight as an upright phone's view of the gap between them.
 */
const nearHunt = (...ring: Parameters<typeof near>): PacedWave => ({ ...near(...ring), spotter: true })
/** A ring of drones along the rider's look (`onLook`), sent at its own second. */
const lookRing = (at: number, count: number, ahead: number, side: number, up: number, spread: number): [number[], PacedWave] =>
  [[at], onLook('hoverDrone', 'ring', spread, count, ahead, side, up)]
/** Drones at one spot along the look: a narrow screen may frame a ring half a step off, but never a column (`placeFormationWave`), and under the deck there is one street to see (#3245). */
const lookSpot = (at: number, count: number, ahead: number, side: number, up: number): [number[], PacedWave] =>
  [[at], onLook('hoverDrone', 'column', 1, count, ahead, side, up)]
/** A bot on the street where the rider looks: lower than any drone hangs, so a look pitched down a drop still has it. */
const lookBot = (at: number, ahead: number, side: number): [number[], PacedWave] => [[at], onLook('billboardBot', 'ring', 0.3, 1, ahead, side, 0)]
/** One drone at each spot along the look: `[second sent, ahead, side, up]`. */
const spots = (list: readonly (readonly [at: number, ahead: number, side: number, up: number])[]) =>
  list.map(([at, ahead, side, up]) => lookSpot(at, 1, ahead, side, up))
/** The wave as a squad that hunts with a spotter (`entities/spawning/surveillance.ts`). */
const hunting = ([at, wave]: [number[], PacedWave]): [number[], PacedWave] => [at, { ...wave, spotter: true }]

export const level7: LevelConfig = {
  id: 'level7',
  name: 'Neon Metropolis',
  description: "The power goes out, the drones don't",
  order: 7,
  biome: 'city',
  // 176 drones (28 of them the Helicopter's escorts, 45 the reserves) and 11 bots, 2860, + 48 drones shot blind (every hunting squad's
  // but its spotter, #1404), 480, + 2 repair drones and the 4 bots their kits rebuild (#1613), 130,
  // + the Helicopter's searchlight, tail rotor and reward (bossSpecs.ts) = 3990, + tricks = 4550, + the champion = 4670, + the encore's prizes (#2695) = 4790
  maxScore: 176 * 15 + 11 * 20 + 48 * 10 + 2 * 25 + 60 + 60 + 400 + 16 * 35 + 40 * REPAIR.kits + CHAMPION.score + ENCORE_POINTS,
  message: 'You cleared Neon Metropolis!',
  nextLevel: 'level8',
  // The ride kit's storyboard down the city's streets (#871, `cityTrack.ts`), shipped in the city world's chunk (#960).
  // The street and the air take turns (#963): billboard bots line the launch's avenue, where the rider is at street
  // level, hover drones patrol the canyons in a V and rings from the lift on (the towers hide the pavements from up
  // there), then the Helicopter (#325) arrives at 40 s over the helix. Every drone wave is a formation ahead of the
  // rider, each drone moved onto the street its approach sees best (`clearOfTowers`): scattered over the whole city, or
  // in the cross streets beside the ride's avenue, the towers hid them (the pacing gate, #950). Rings, not a spiral:
  // a ring's anchor is on the rails ahead, where the rider looks, and a spiral's 260 off to the side, behind the
  // towers. A skill again (#1059): drones climb out of the canyon and bots drop through the street a few seconds after the
  // rider first sees them (`DRONE_FLEE` 4 s, `STREET_DROP` 3.5 s), so a missed one is a lost score; the bots spread wide, the opening ones along the launch's avenue (`within`, #2525: past its turn the towers hid them), and the
  // V, the lift rings and most street rings each hang where that second of the ride has the street open (`over`, #2508). A ring every two seconds from 14 s to 31 s and a last one at 32 s, after two lift rings and Street March (#1185),
  // and two seconds after Street March, three after Lockdown, so two waves don't stand one behind the other down the street (bunching). Spotted! (#1404): most squads of drones hunt
  // with a spotter, its searchlight sweeping across the car: once it finds the car the squad climbs out a second later,
  // and shot first it leaves the squad blind (`entities/spawning/surveillance.ts`): blind drones stay to be shot and pay more (#3386). The rest keep `DRONE_FLEE`'s timer: a few more searchlights put the flicker over its ceiling.
  // The rings are short, and the reserves between them keep the frame from emptying for a player at four hits a second (#3386); escorts in the fight.
  // paceLevel reads the weights as shares of `waveSpan`; they sum to it (45 s), so each is the seconds to the next wave.
  // The waves after the paced ones are written in place, not as constants: every level loads this file, and that gzips smaller (#3386).
  ...withWavesAt(paceLevel({
    waves: [
      // Each bot wave arrives with a repair drone over its street (#1613, `botRepair.hot.ts`): shot first, its bots stay down.
      { type: 'billboardBot', count: 5, waveLabel: 'Billboard Bots!', formationSpread: 4, within: [60, 1700], repairCrew: 1, weight: 0.4 },
      // START_LINE: a ring high over the rails down the avenue as the car launches, clear of the bots on its kerbs (#2525), between the first bots and the V (#2461).
      near(2, 380, 0, 160, 2, 0.01),
      // For an upright phone at 2 s (#3307), which the V reaches late; the start line's third, so no later wave's slots move. In the paced list: a 0 s wave after it would send every wave before it at the start (`openingWave`).
      onLook('hoverDrone', 'ring', 0.8, 2, 600, 0, 130, 0.59),
      { type: 'hoverDrone', count: 6, waveLabel: 'Drones Incoming!', formation: 'v', ...over(450, 120, 60, 3.2), spotter: true },
      nearHunt(3, 450, 60, 130, 2),
      { type: 'hoverDrone', count: 3, waveLabel: 'Surveillance Ring!', formation: 'ring', weight: 2.99, formationSpread: 2.5, spotter: true },
      nearHunt(3, 330, 120, 30, 1.4, 0.01),
      nearHunt(5, 550, 60, 130, 1.4, 2, 'Rooftop Patrol!'),
      nearHunt(5, 400, -60, 130, 2, 2.5),
      nearHunt(3, 280, -60, 90, 0.9, 1.5),
      // `within`: further down the street the bots stood in one aim-assist circle (#2736)
      { type: 'billboardBot', count: 3, waveLabel: 'Street March!', weight: 2, formationSpread: 2, within: [60, 1300], repairCrew: 1 },
      nearHunt(4, 180, 0, 60, 2.4, 2, 'Street Sweep!'),
      nearHunt(4, 330, 120, 10, 2, 1),
      near(1, 450, 0, 90, 1.3, 1),
      nearHunt(2, 230, 60, 130, 1.3, 2),
      // UNDER_DECK: under the highway (21–23 s) its deck hides all but a band of street over the rails: the ring before Lockdown hangs low and
      // close in it, over the closed corner (#2104), more than the rider clears before the banner (#2291).
      nearHunt(3, 170, 95, 15, 1.3, 2),
      nearHunt(5, 200, 90, 140, 3.2, 2, 'Lockdown!'),
      near(3, 650, 0, 90, 1.6, 1),
      nearHunt(4, 650, 0, 70, 2.4, 2),
      // High over the rails: at 90 a drone passed the car at 33 s, nearer than the street sweeper, and took a beginner's hit from him (#3386)
      nearHunt(4, 550, 0, 240, 2.4, 2),
      // The last three rings are short: the towers hid most of them, so their drones come as the stragglers (#2259, #2291, #2461)
      // All but the third hang further off than the street sweeper, who is there from 30 s (#2655)
      near(1, 380, 60, 130, 2.5),
      // Round the helix's first turn, as the street rings run out (#2461)
      near(1, 450, 0, 30, 1.4),
      near(1, 450, -240, 130, 1.3),
      nearHunt(3, 450, -60, 80, 1.3, 13),
    ],
    boss: 'helicopter',
  }),
    // SWEEP_LEAD: the first of Street Sweep (#2736): one in sight as its banner goes up, one for the turn under it, where an upright phone had nothing until the ring itself is in.
    [[11], nearHunt(2, 600, -60, 160, 1.3)],
    [[13], nearHunt(3, 450, 0, 160, 1.3)],
    // GAP_FILLERS: ones and twos where a desktop had one target or none (#3205), each where both a wide screen and an upright phone see it
    // past the towers: at 16-20 s, 22 s and from 34 s to the Helicopter; the bot stands at the foot of the first drop,
    // where the look points at the street and every drone is over the frame (18.6-18.9 s, #3277). The pair sent at 13 s hangs over the street the turn comes round to, where an upright phone had only bots behind towers (15 s, #3277).
    // The two `lookSpot`s come into view together at ~20.3 s, before the highway's deck closes over the street (#3254). The fillers come out of Street March and the street rings, whose
    // spare drones hung behind the towers. Their place in the list is tuned: it moves the later waves' seeded slots, and with them seed 42's flicker count and how long a Night Ride holds one picture.
    lookRing(13, 2, 220, 0, 0, 0.8),
    lookRing(35, 1, 450, -300, 0, 0.3),
    lookRing(34, 1, 330, -60, 110, 0.3),
    lookRing(38, 1, 450, -300, 60, 0.3),
    lookRing(35, 1, 230, -160, 110, 0.3),
    lookSpot(19, 1, 330, 0, 120),
    lookRing(34, 2, 230, 300, 160, 0.4),
    lookBot(16, 260, 45),
    lookSpot(16, 1, 450, -60, 20),
    lookRing(21, 1, 330, -300, 40, 1),
    lookRing(18, 1, 230, -300, 110, 0.3),
    // STRAGGLERS: round the helix for the last of the blackout (#2259, #2461), each hung where an upright phone, an iPad and a wide screen all look
    // from two seconds after it is sent, when its drones can be shot (#2736). The two at 31 s hang nearer than the street sweeper, who fills an
    // upright frame at 33.8 s (#3095), and high over the rails: lower, the car ran into them, and one shot there filled the sky (#3302). The first three are not round the helix: a pair over the first of the lift, where a phone had one target for
    // two seconds (#3152), and a pair at eye height down the street past the highway: its deck hides all else as Lockdown comes (#3245).
    // The last five hang along the look, for a phone's and an iPad's thin seconds as the Helicopter comes (#3152, #3245).
    lookRing(4, 2, 450, -60, 160, 1),
    lookSpot(20, 2, 230, -60, 20),
    lookRing(31, 2, 330, 160, 130, 1),
    [[31], near(2, 230, -120, 100, 1)],
    lookRing(33, 1, 450, -300, 60, 0.3),
    lookRing(37, 3, 600, 240, 180, 1),
    lookRing(33, 1, 450, -300, 160, 0.3),
    lookRing(35, 2, 700, 0, 160, 1),
    hunting(lookRing(36, 2, 700, 0, 160, 1)),
    lookRing(38, 1, 450, -300, 0, 1),
    // ESCORTS: the Helicopter's (#1753), 28 drones a few at a time (#2651). Each hangs where an
    // upright phone sees past the towers and the climb's rail, further off than it: the nearest thing is what the rider shoots, so
    // they are left for its shut moments. Each can be shot about two seconds after it is sent.
    // The high ring at 45 s hangs far up the climb: nearer, its drones were black shapes against his light (#3095).
    // The twelve from 51 s on hang over the rooftop circuit for a rider he is still up on (#3053), high enough to clear the towers: the look turns left ~38° a second
    // there, so an upright phone has each for about a second, the further left the later, and one or two come every second (#3302).
    // Its kill ends the run (`endsRun`), so an escort left up is a lost score.
    lookRing(40, 1, 750, -60, 150, 0.3),
    lookRing(41, 2, 750, -60, 150, 0.3),
    lookRing(42, 2, 800, -160, 80, 0.6),
    lookRing(43, 2, 700, -60, 160, 0.3),
    lookRing(45, 3, 750, -130, 120, 0.5),
    lookRing(45, 3, 450, 0, 700, 0.9),
    lookRing(49, 3, 200, -20, 480, 0.5),
    lookRing(51, 1, 600, -240, 180, 0.3),
    lookRing(52, 1, 600, -240, 180, 0.3),
    lookRing(53, 2, 600, -240, 180, 0.6),
    lookRing(54, 1, 600, -240, 180, 0.3),
    lookRing(55, 1, 600, -240, 180, 0.3),
    lookRing(56, 2, 600, -240, 180, 0.6),
    lookRing(56, 1, 500, -400, 180, 0.3),
    lookRing(57, 1, 600, -190, 180, 0.3),
    lookRing(57, 1, 600, -120, 180, 0.3),
    lookRing(58, 1, 600, -240, 180, 0.3),
    // DROP_BOT: a second bot at the foot of the first drop, for a wide, low screen that has shot the first by 18.6 s (#3302). Last in the list, so it moves no other wave's seeded slots, and well off the rails: nearer, it stood in one aim-assist circle with the drones at 19 s.
    lookBot(17, 225, -100),
    // RESERVES: for a player at four hits a second (#3386): ones along the look, two seconds before the sky would empty, out of the drones and bots the towers hid.
    // Picked by simulating the rides, so that neither a wide screen nor an upright phone runs out and few stand in one aim-assist circle. Last in the list, so moving one moves no other wave's seeded slots.
    ...spots([
      [1, 450, -110, 40], [1, 450, 0, 130], [3, 800, -90, 150], [3, 330, 50, 110], [3, 700, 0, 20], [3, 330, -50, 110],
      [3, 330, 0, 30], [3, 600, 0, 60], [8, 600, 0, 60], [9, 700, 0, 20], [9, 450, 110, 40], [9, 600, 0, 60],
      [9, 330, 50, 110], [10, 800, 90, 150], [10, 600, -130, 60], [10, 700, 0, 20], [12, 600, 130, 60], [13, 330, 50, 110],
      [14, 700, 0, 20], [16, 450, 110, 40], [16, 330, 0, 30], [19, 600, 0, 60], [19, 330, 50, 110], [19, 330, 0, 30],
      [21, 330, 50, 110], [21, 600, 130, 60],
    ]),
    lookBot(22, 300, 60),
    ...spots([
      [22, 450, 0, 130], [23, 330, -50, 110], [23, 450, 0, 130], [23, 330, 50, 110], [24, 330, 0, 30], [25, 600, 0, 60],
      [25, 800, -90, 150], [26, 600, 130, 60], [26, 800, 90, 150], [27, 600, -130, 60], [28, 600, -130, 60], [28, 700, 0, 20],
      [30, 450, -110, 40], [31, 600, 130, 60],
    ]),
    hunting(lookRing(36, 2, 650, 120, 130, 1)),
    hunting(lookRing(37, 2, 650, 0, 130, 1)),
    lookRing(39, 1, 700, 0, 130, 0.3),
  ),
  starThresholds: STAR_SHARES,
  // Grid Down (#1406, `city/grid.ts`): at the airtime crest (26 s) a substation down the street ahead arcs, "Grid Down!",
  // and the power fails in a front across the city and past the car; the enemies are the brightest things left, and
  // the city comes back on from where the Helicopter falls.
  environment: {},
  mechanics: { gridDown: true, encore: true },
  champion: true,
}
