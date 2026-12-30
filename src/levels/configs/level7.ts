import type { LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, REPAIR, STAR_SHARES } from '../scoring'
import { over, withWavesAt } from './shared'

/**
 * Level 7's near drone rings, spread into each wave with its count and weight: nearer than a ring's default 700, since
 * further off a ring of six fits in one aim-assist circle (#1059). Nine to a ring (#1753, seven in #1185), spread wider than the street: the
 * hoop's sides stand in the towers, and the drones the street shows stand far apart. A narrower hoop, or ten to a ring, lines
 * the rings up down the middle of the street, one behind the next, four to seven in one circle at a time.
 */
const NEAR_RING = { type: 'hoverDrone', formation: 'ring', ...over(450, 0, 10, 3.8) } as const
/**
 * Down the first drop and under the highway (16–24 s), hunting with a spotter. Each is hung for its stretch (`over`, #2508): over the car's own
 * street, high enough that neither the towers nor the deck of the lift hides it, and as tight as an upright phone's view of the gap between them.
 */
const DROP_RING = { ...NEAR_RING, spotter: true } as const
/**
 * The Helicopter's escorts (#1753), twenty drones a few at a time (#2651): second, count, place, spread. Each hangs where an
 * upright phone sees past the towers and the climb's rail, further off than it: the nearest thing is what the rider shoots, so
 * they are left for its shut moments. Each can be shot about two seconds after it is sent.
 * The high ring at 45 s hangs far up the climb: nearer, its drones were black shapes against his light (#3095).
 * The last four hang over the rooftop circuit for a rider he is still up on (#3053), high enough to clear the towers: the look turns left ~38° a second
 * there, so an upright phone has each for about a second.
 * Its kill ends the run (`endsRun`), so an escort left up is a lost score.
 */
const ESCORTS = ([
  [40, 1, { ahead: 750, side: -60, up: 150, onLook: true }, 0.3],
  [41, 2, { ahead: 750, side: -60, up: 150, onLook: true }, 0.3],
  [42, 2, { ahead: 800, side: -160, up: 80, onLook: true }, 0.6],
  [43, 2, { ahead: 700, side: -60, up: 160, onLook: true }, 0.3],
  [45, 3, { ahead: 750, side: -130, up: 120, onLook: true }, 0.5],
  [45, 3, { ahead: 450, side: 0, up: 700, onLook: true }, 0.9],
  [49, 3, { ahead: 200, side: -20, up: 480, onLook: true }, 0.5],
  [52, 1, { ahead: 600, side: -240, up: 180, onLook: true }, 0.3],
  [54, 1, { ahead: 600, side: -240, up: 180, onLook: true }, 0.3],
  [56, 1, { ahead: 500, side: -400, up: 180, onLook: true }, 0.3],
  [57, 1, { ahead: 600, side: -240, up: 180, onLook: true }, 0.3],
] as const).map(([at, count, formationOrigin, formationSpread]): [number[], PacedWave] => [[at], { type: 'hoverDrone', count, formation: 'ring', formationOrigin, formationSpread }])
/**
 * Three drones for the second the last ring is shot and the next is still flying in (#2104): a formation takes ~1.5 s to
 * fly into view, so each comes about that long before the frame would empty.
 */
const FILL_RING = { ...NEAR_RING, count: 3, formationSpread: 6 } as const
const ring = (at: number, count: number, place: Pick<PacedWave, 'formationOrigin' | 'formationSpread'>): [number[], PacedWave] => [[at], { type: 'hoverDrone', count, formation: 'ring', ...place }]
/** The first of Street Sweep (#2736): one in sight as its banner goes up, one for the turn under it, where an upright phone had nothing until the ring itself is in. */
const SWEEP_LEAD = [ring(11, 2, over(600, -60, 160, 1.3)), ring(13, 4, over(450, 0, 160, 1.3))]
/**
 * Stragglers round the helix for the last of the blackout (#2259, #2461), each hung where an upright phone, an iPad and a wide screen all look
 * from two seconds after it is sent, when its drones can be shot (#2736). The two at 31 s hang nearer than the street sweeper, who fills an
 * upright frame at 33.8 s (#3095). The first is not round the helix: it hangs low under the highway, where an iPad saw nothing.
 */
const STRAGGLERS = [
  ring(20, 2, over(230, 0, 10, 1.3)),
  ring(31, 2, { formationOrigin: { ahead: 330, side: 160, up: 50, onLook: true }, formationSpread: 1 }),
  ring(31, 2, over(230, -120, 10, 1)),
  ring(33, 2, over(450, -240, 50, 1)),
  ring(34, 2, over(450, 240, 50, 1)),
  ring(35, 2, over(600, 0, 80, 2.4)),
  ring(35, 2, over(600, -60, 250, 1)),
  ring(36, 2, over(600, -60, 80, 1.3)),
  ring(36, 4, over(330, -160, 20, 1.3)),
  ring(37, 2, { formationOrigin: { ahead: 600, side: 240, up: 180, onLook: true }, formationSpread: 1 }),
]
/** A ring high over the rails down the avenue as the car launches, clear of the bots on its kerbs (#2525), between the first bots and the V (#2461). */
const START_LINE = { type: 'hoverDrone', count: 3, formation: 'ring', ...over(380, 0, 160, 3.2) } as const
/**
 * Under the highway (21–23 s) its deck hides all but a band of street over the rails: the ring before Lockdown hangs low and
 * close in it, over the closed corner (#2104), more than the rider clears before the banner (#2291).
 */
const UNDER_DECK = over(170, 95, 50, 1.3)

export const level7: LevelConfig = {
  id: 'level7',
  name: 'Neon Metropolis',
  description: "The power goes out, the drones don't",
  order: 7,
  biome: 'city',
  // 155 drones (20 of them the Helicopter's escorts, 15 the fill rings, 6 Street Sweep's lead, 22 the stragglers, 3 the start line) and 24 bots, 2820, + 52 drones shot blind (the V's, the lift rings' and
  // the drop rings' but their spotters, #1404), 520, + 2 repair drones and the 4 bots their kits rebuild (#1613), 130,
  // + the Helicopter's searchlight, tail rotor and reward (bossSpecs.ts) = 3975, + tricks = 4535, + the champion = 4655, + the encore's prizes (#2695) = 4775
  maxScore: 155 * 15 + 24 * 20 + 52 * 10 + 2 * 25 + 60 + 60 + 400 + 16 * 35 + 40 * REPAIR.kits + CHAMPION.score + ENCORE_POINTS,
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
  // and two seconds after Street March, three after Lockdown, so two waves don't stand one behind the other down the street (bunching). Spotted! (#1404): the V, the lift rings and the drop rings each hunt
  // with a spotter, its searchlight sweeping across the car: once it finds the car the squad climbs out a second later,
  // and shot first it leaves the squad blind (`entities/spawning/surveillance.ts`); the street rings keep `DRONE_FLEE`'s timer.
  // Each wave is more than a player at three hits a second clears before the next arrives, so the frame doesn't empty between them:
  // rings of up to nine and a longer Street March once Alex found it easier than the others (#1734, #1753), and escorts in the fight.
  // paceLevel reads the weights as shares of `waveSpan`; they sum to it (45 s), so each is the seconds to the next wave.
  ...withWavesAt(paceLevel({
    waves: [
      // Each bot wave arrives with a repair drone over its street (#1613, `botRepair.hot.ts`): shot first, its bots stay down.
      { type: 'billboardBot', count: 12, waveLabel: 'Billboard Bots!', formationSpread: 4, within: [60, 1700], repairCrew: 1, weight: 0.4 },
      { ...START_LINE, weight: 0.6 },
      { type: 'hoverDrone', count: 9, waveLabel: 'Drones Incoming!', formation: 'v', ...over(450, 120, 60, 3.2), spotter: true },
      { ...FILL_RING, ...over(450, 60, 130, 2) },
      { type: 'hoverDrone', count: 7, waveLabel: 'Surveillance Ring!', formation: 'ring', weight: 2.99, formationSpread: 2.5, spotter: true },
      { ...FILL_RING, ...over(330, 120, 30, 1.4), weight: 0.01 },
      { type: 'hoverDrone', count: 8, waveLabel: 'Rooftop Patrol!', formation: 'ring', weight: 2, ...over(550, 60, 130, 1.4), spotter: true },
      { type: 'hoverDrone', count: 6, formation: 'ring', weight: 2.5, ...over(400, -60, 130, 2), spotter: true },
      { ...FILL_RING, ...over(280, -60, 90, 0.9), weight: 1.5 },
      // `within`: further down the street the bots stood in one aim-assist circle (#2736)
      { type: 'billboardBot', count: 12, waveLabel: 'Street March!', weight: 2, formationSpread: 2, within: [60, 1300], repairCrew: 1 },
      { ...NEAR_RING, ...over(180, 0, 60, 2.4), waveLabel: 'Street Sweep!', weight: 2, count: 4 },
      { ...DROP_RING, ...over(330, 120, 10, 2), weight: 1, count: 7 },
      { ...FILL_RING, ...over(450, 0, 90, 1.3), weight: 1 },
      { ...DROP_RING, ...over(230, 60, 130, 1.3), weight: 2, count: 7 },
      { ...DROP_RING, ...UNDER_DECK, weight: 2, count: 7 },
      { ...DROP_RING, ...over(200, 90, 130, 3.2), waveLabel: 'Lockdown!', weight: 2, count: 9 },
      { ...FILL_RING, ...over(330, 60, 20, 1.3), weight: 1 },
      { ...NEAR_RING, ...over(380, 0, 10, 4.5), weight: 2, count: 7 },
      { ...NEAR_RING, ...over(330, 120, 130, 2.5), weight: 2, count: 7 },
      // The last three rings are short: the towers hid most of them, so their drones come as the stragglers (#2259, #2291, #2461)
      // All but the third hang further off than the street sweeper, who is there from 30 s (#2655)
      { ...NEAR_RING, ...over(380, 60, 130, 2.5), count: 3 },
      // Round the helix's first turn, as the street rings run out (#2461)
      { ...NEAR_RING, ...over(450, 0, 30, 1.4), count: 2 },
      { ...NEAR_RING, ...over(450, -240, 130, 1.3), count: 3 },
      { ...NEAR_RING, ...over(450, -60, 80, 1.3), weight: 13, count: 3 },
    ],
    boss: 'helicopter',
  }), ...SWEEP_LEAD, ...STRAGGLERS, ...ESCORTS),
  starThresholds: STAR_SHARES,
  // Grid Down (#1406, `city/grid.ts`): at the airtime crest (26 s) a substation down the street ahead arcs, "Grid Down!",
  // and the power fails in a front across the city and past the car; the enemies are the brightest things left, and
  // the city comes back on from where the Helicopter falls.
  environment: {},
  mechanics: { gridDown: true, encore: true },
  champion: true,
}
