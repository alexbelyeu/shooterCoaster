import type { FormationOrigin, LevelConfig } from '@/types/level'
import { paceLevel, type PacedLevel, type PacedWave } from './pacing'
import { GEODE_SINGS, REPAIR, STAR_SHARES, THE_CATCH, UNCORKED } from './scoring'
import { STONE_GAZE } from '@/combat/stoneGaze'
// Level 1's ride as plain numbers: the ride elements that build it stay out of the startup JS (#863). Every other generated
// ride is its world chunk's (`World.rides`), out of the startup JS altogether (#960).
import { PARK_LEVEL_RIDE } from './environments/biomes/themePark/parkLevel'

/** Level 1's lift-hill rings (`formationOrigin`). */
const LIFT_RINGS = { ahead: 700, side: 250, up: 150 }
/** The first of them (#2567), small, in the great carousel's open middle, where its canopy hides few from the climb. */
const CAROUSEL_RING = { ahead: 230, side: 0, up: 30 }
/**
 * Level 1's small rings over the rails (#2466), where an upright phone sees them too: one balloon of each colour, in view by
 * each of the Barker's calls at 21, 27 and 33 s, then up the second lift to the Blimp.
 */
const RAIL_RINGS = { ahead: 550, side: 0, up: 170 }
const RAIL_RINGS_AT = [19, 25, 32, 34, 35, 36]

/** Where a wave hangs, and how wide. */
const over = (ahead: number, side: number, up: number, formationSpread: number) => ({ formationOrigin: { ahead, side, up }, formationSpread })

/**
 * Level 4's skuas (#1060, #937), up in the sky a climb looks at: the car pitches ~34° up the chain lift and up onto the ridge,
 * and every snowman is under the frame or behind the ridge; down the helix the glacier wall hides the brutes.
 */
function skuas(own?: Partial<PacedWave>): PacedWave {
  return { type: 'skua', count: 8, formation: 'ring', ...over(600, 200, 120, 1.25), weight: 2, ...own }
}

/** Skuas in single file (#2568). */
const skuaFile = (count: number, ahead: number, side: number, up: number, formationSpread: number, weight: number, waveLabel?: string): PacedWave =>
  skuas({ count, waveLabel, formation: 'column', ...over(ahead, side, up, formationSpread), weight })

/**
 * The Yeti's skuas (#2261): four in the first half of its fight, something else to shoot. Out past it, so its fists are not hidden behind them as they
 * come. One wave (#2321): three kept up to six of them nearer than its fists for 8 s, and a player at 2 hits a second never beat it.
 */
const YETI_SKUAS: PacedWave = skuas({ count: 4, ...over(1500, 0, 250, 3) })
const YETI_SKUAS_AT = [41]

/** Four skuas up the valley as the helix swings the rider out into it (#2564), before the Yeti arrives. */
const VALLEY_SKUAS: PacedWave = skuas({ count: 4, ...over(700, 0, 90, 2) })

/** Snowmen down off the last ice cliffs the Yeti brings down (#2512, `biomes/arctic/shelfBreak.ts` `CLINGERS`), while it is aboard. */
const YETI_CLINGERS: PacedWave = { type: 'snowman', count: 4, breakOut: true }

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
 * The Helicopter's escorts (#1753), fifteen drones a few at a time (#2651): second, count, place, spread. Each hangs where an
 * upright phone sees past the towers and the climb's rail, further off than it: the nearest thing is what the rider shoots, so
 * they are left for its shut moments. Its kill ends the run (`endsRun`), so an escort left up is a lost score.
 */
const ESCORTS = ([
  [41, 4, { ahead: 700, side: -160, up: -80, onLook: true }, 0.3],
  [42, 4, { ahead: 800, side: -160, up: 80, onLook: true }, 0.6],
  [43, 3, { ahead: 700, side: -60, up: 160, onLook: true }, 0.3],
  [47, 2, { ahead: 380, side: -60, up: 80, onLook: true }, 0.3],
  [47, 2, { ahead: 300, side: -60, up: 160 }, 0.3],
] as const).map(([at, count, formationOrigin, formationSpread]): [number[], PacedWave] => [[at], { type: 'hoverDrone', count, formation: 'ring', formationOrigin, formationSpread }])
/**
 * Three drones for the second the last ring is shot and the next is still flying in (#2104): a formation takes ~1.5 s to
 * fly into view, so each comes about that long before the frame would empty.
 */
const FILL_RING = { ...NEAR_RING, count: 3, formationSpread: 6 } as const
/** Stragglers close by on the helix, where the car looks. */
const CLOSE_BY = { type: 'hoverDrone', formation: 'ring', ...over(230, -60, 45, 1.4) } as const
/**
 * Stragglers in the canyon for the last of the blackout (#2259, #2291), a wave a second round the helix (#2461): a pair down the street it turns onto, rings `CLOSE_BY`, the last further round for
 * the second before the Helicopter. On the street rings' anchor the towers or the turn took them out of view.
 */
const STRAGGLERS = [
  [[34], { type: 'hoverDrone', count: 2, formation: 'line', ...over(500, -150, 50, 1.3) }],
  [[35], { ...CLOSE_BY, count: 3 }],
  [[36, 37], { ...CLOSE_BY, count: 4 }],
  [[38], { type: 'hoverDrone', count: 3, formation: 'ring', ...over(330, -60, 20, 1.4) }],
] satisfies [number[], PacedWave][]
/** A ring high over the rails down the avenue as the car launches, clear of the bots on its kerbs (#2525), between the first bots and the V (#2461). */
const START_LINE = { type: 'hoverDrone', count: 4, formation: 'ring', ...over(380, 0, 160, 3.2) } as const
/** Up the sky the climb points at (#2461), between two rings of escorts: over the car's nose, since the climb steepens by the time they are in (#2474). */
const CLIMB_RING = { type: 'hoverDrone', count: 5, formation: 'ring', formationOrigin: { ahead: 200, side: 0, up: 170, onLook: true }, formationSpread: 1.2 } as const
/**
 * Under the highway (21–23 s) its deck hides all but a band of street over the rails: the ring before Lockdown hangs low and
 * close in it, over the closed corner (#2104), more than the rider clears before the banner (#2291).
 */
const UNDER_DECK = over(170, 95, 50, 1.3)
/** Level 8's toucan rings, each hung where that second of the ride has open air (`over`, #2562). */
const toucans = (count: number, ...at: Parameters<typeof over>) => ({ type: 'toucan', count, formation: 'ring', ...over(...at) }) as const
/** Level 8's temple spiders in its dark passage (#1238): three a second, spread wide down its walls. */
const PASSAGE_SPIDERS = { type: 'templeSpider', count: 3, formationSpread: 5 } as const
/** Level 8's fight waves (#1183): small Vs high either side of the Temple Guardian, wide enough not to bunch as they flee. */
const FIGHT_TOUCANS = { type: 'toucan', count: 4, formation: 'v', formationSpread: 7 } as const
const FIGHT_LEFT = { ...FIGHT_TOUCANS, formationOrigin: { ahead: 900, side: -200, up: 80 } } as const
const FIGHT_RIGHT = { ...FIGHT_TOUCANS, formationOrigin: { ahead: 900, side: 350, up: 80 } } as const
/** Level 8's run-up to it (#2289): Vs left of the rails, where the helix looks. */
const HELIX_TOUCANS = { ...FIGHT_TOUCANS, ...over(600, -200, 100, 2) } as const
/** Level 9's sky mantas (#1344): a line rising out of the hole in the clouds (its entry comes up out of the floor) beside and
 *  well under the track, over the drop, gliding there spread wide. */
const SKY_MANTAS = { type: 'skyManta', count: 5, formation: 'line', ...over(600, -180, -150, 3) } as const

/** The Kite Fortress's raiders (#2460): the right sail's pair flies over it, the left's and its hangar's under it, clear of its lanterns and core. */
const FORTRESS_PAIR = { type: 'kiteRaider', count: 2, formation: 'line', formationSpread: 5 } as const

/** Level 2's first scorpions (#2297): an even line, so none stands on the rails. */
const STATION_SCORPIONS = { ahead: 500, side: 0, up: 0 } as const
/** Level 5's near ember spirals: at the default 900 ahead, the volcano's flank hid them up the lift (#937); no further to the side than an upright phone sees (#2569). */
const NEAR_EMBERS = { ahead: 300, side: 70, up: 160 }
/** Straight down the track: out of the cone the rider sees only through its exit hole, so anything off to the side is hidden. */
const EXIT_EMBERS = { ahead: 400, side: 0, up: 30 }
/** From the drop tower's top: further than the track's fall and floor turn stay in view, so the line stands across the cone's
 *  floor straight ahead of where the stopped car looks (`formationFrame`'s fallback), not under it (#2174). */
const TOWER_IMPS = { ahead: 1000, side: 0, up: 0 }
/** Level 5's embers up the turn to the turntable: on the rails, where an upright phone looks as the golems and drakes leave its frame (#2358). */
const TURN_EMBERS = { ahead: 500, side: 0, up: 30 }
/** Level 5's last embers: right of the turn to the turntable, in view until the Titan's tell holds the combo (#2258). */
const TELL_EMBERS = { ahead: 1000, side: 400, up: 60 }

/**
 * Level 3's jellyfish (#937): a small line every 2 s, each placed in view where the rider is when it arrives, so one is
 * coming up as the last is shot (a scattered wave of twenty was cleared in 4 s up the lift, and nothing until the sharks).
 * Nearer the track than a line's default, so one straight ahead where the track doubles back is still in view; `side` -1
 * puts it on the track's other side, so the next line up the lift doesn't stack behind the last (#1186).
 */
function jellyfishLine(count: number, formationSpread: number, side: 1 | -1 = 1, weight = 2, waveLabel?: string): PacedWave {
  const formationOrigin = { ahead: 600, side: 240 * side, up: 0 }
  return { type: 'jellyfish', count, waveLabel, formation: 'line', formationOrigin, formationSpread, weight }
}

/**
 * Jellyfish in a column down the rails on one side, `up` over them: by default hanging in the wreck's ribs up level 3's first lift
 * (#2413), over the rider's head. The Kraken drags pairs under with the car (#2422), on the right, clear of its eye on the left:
 * threes drew so many of a phone rider's shots that the eye was out of view before it fell.
 */
function jellyColumn(side: number, ahead = 200, up = 24, count = 3, formationSpread = 1.2): PacedWave {
  return { ...jellyfishLine(count, formationSpread), formation: 'column', formationOrigin: { ahead, side, up } }
}

/** Jellyfish abreast between the car and the Kraken's head as he drags it under and as it climbs out (#2514): any further off, his head hides them. */
const jellyInGrip = (count: number, side: number, up: number): PacedWave =>
  ({ ...jellyfishLine(count, 1.5), formationOrigin: { ahead: 250, side, up, onLook: true } })

/** Jellyfish and flying fish by the rails through level 3's corkscrew (#2465). */
const ROLL_JELLIES = jellyColumn(40, 300, 10, 2, 4)
const ROLL_FISH = { formationOrigin: { ahead: 450, side: 40, up: 0 } }

/**
 * Level 3's sharks (#1059, #1186): a line of a few across the view round the glass tunnel, alternate lines on either side
 * of it. Trackside shoals stood end-on down the tunnel, three or four in one aim circle. Spread 10, not 4.5 (#1380): with the
 * rider's shots on Free the Whale's floats at 14–16 s, the lines left alive in the tunnel bunched four in one aim circle.
 */
function shoal(count: number, side: 1 | -1 = 1, weight = 1.5, waveLabel?: string): PacedWave {
  return { ...jellyfishLine(count, 10, side, weight, waveLabel), type: 'shark', formationOrigin: { ahead: 700, side: 300 * side, up: 0 } }
}

/** Level 3's sharks in the Rogue Wave's face (#1375): a line along its crest once it has risen out of the sea (~21 s, after the earlier shoals have dived: spawned as it starts to rise, at 19 s, they stood near the horizon in one aim circle with those), riding it at the car. Weight 1, a shoal's. */
const SURFERS: PacedWave = { type: 'shark', count: 4, waveLabel: 'Rogue Wave!', surf: true }

/**
 * Level 3's flying fish (#1059, #1186): a wide line across the view, on the side the sharks' first line isn't. Spread 8, not
 * 6 (#1466): at 6 the bloom's two late lines put four in one aim circle for four seconds (28–32 s), over level3's
 * `bunchingP90Max` once the run ended at the Kraken's defeat instead of cruising on to 60 s. Spread 5 (#2171) once the lines
 * were of five and six and the bloom's jellies of three: at 8 a line's far fish stood 1000+ away behind the sea stacks,
 * never shootable and never seen, so never diving, alive through the fight (bunching p90 stays 3).
 */
const FLYING_FISH_LINE = { ahead: 700, side: -300, up: 0 }
function flyingFish(count: number, weight: number): PacedWave {
  return { type: 'flyingFish', count, formation: 'line', formationOrigin: FLYING_FISH_LINE, formationSpread: 5, weight }
}

/**
 * Level 3's flying-fish shoal and the shark that hunts it (#1614): one wave, so both arrive the same second (each is placed
 * from where the rider is as it arrives, so a second apart the shark would start a ride's second down the track). Spread 3,
 * not 0.5 (#2075): packed tighter, the burst's seven leapt in one aim circle from 19.5 s for five seconds (`challenge` bunching).
 */
const FISH_SHOAL: PacedWave = { ...flyingFish(7, 1), waveLabel: 'Flying Fish!', shoal: { hunter: { ahead: 900, side: -470, up: 0 } }, formationSpread: 3 }

/**
 * Level 4's waves (#937): nine snowmen (eight scouts, which hold the scene's draw calls at 10 s) every ~2 s, standing in lines across the rider's view at three times a line's
 * spacing (#1059). Strung out along the track instead, the far ones of a wave stacked up down the valley in one aim-assist
 * circle (13 at the ice cave's exit, 12 on the ridge).
 */
function snowmen(own: Partial<PacedWave>): PacedWave {
  return { type: 'snowman', count: 9, formation: 'line', formationSpread: 3, weight: 2, ...own }
}

/** Wave and boss times come from the pacing template (`pacing.ts`): a level lists its roster, never seconds. */
/**
 * Waves at their own level seconds, after the paced ones (so those keep their seeded slots): during the boss's fight (#1059:
 * level 2's crows over the Giant Scorpion's slalom), or timed to a set-piece (#1369: level 1's balloons in the Hall of Mirrors). Not a `Roster` field, to keep `paceLevel` out of the startup JS budget's way; their seconds
 * are checked in LevelRegistry.test.ts.
 */
function withWavesAt(paced: PacedLevel, ...waves: [seconds: number[], wave: PacedWave][]): PacedLevel {
  for (const [seconds, wave] of waves) for (const spawnDelay of seconds) paced.enemies.push({ ...wave, spawnDelay })
  return paced
}

/** The Hall of Mirrors' balloons (#1369) hang in level 1's tunnel from this second, before the car reaches it (15.5 s). */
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
 * Level 10's bat roosts (#1610) hang under the drift's sets from these seconds, the drift running from 10 to 21 s. The
 * second comes at 15 s, while six free sets are still ahead of the car (#1636: from 19 s it fell back onto sets behind it).
 */
const ROOSTS_AT = [9, 15]
/** Level 10's rings from the lake on (#2469): far enough down the crossing that a phone still has the last of one as the next flies in. */
const LAKE_FAR: FormationOrigin = { ahead: 1300, side: 0, up: 220 }
const LAKE_NEAR: FormationOrigin = { ...LAKE_FAR, ahead: 1000 }
/** Outside the turn onto the geode straight, where the seat looks. */
const GEODE_TURN: FormationOrigin = { ahead: 700, side: -250, up: 200 }
const batRing = (count: number, formationSpread: number, formationOrigin: FormationOrigin, wave: Partial<PacedWave> = {}): PacedWave => ({
  type: 'bat', count, formation: 'ring', formationSpread, formationOrigin, echo: true, ...wave,
})
/** The roost the Mine Wyrm breaks through (#2563, `ROOST_POURS`): a tight ring pouring out round him, past his weak points so they stay the nearer shot (at spread 2.5 a phone lost one of his six central windows). */
const roostPour = (releasedBy: string, count: number, ahead: number): PacedWave =>
  batRing(count, 1, { ahead, side: 120, up: 100, onLook: true }, { releasedBy })
/**
 * Level 6's pests let loose by the Medusa's stare (#1892), each `formationOrigin` from where the car is as her eyes open: a line of
 * rats on the pit floor left of the rails, as near the car as the floor shows while she holds the view, clear of the combo ring (her
 * dais hides the floor behind it, #1900), and a row of dust in the air between the car and her, nearer than her snakes, so the
 * rider meets stone pests on the way to breaking the stare (#2260).
 */
const STARE_RATS = 3
const STARE_DUST = 4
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
const hungDust = (count: number, ahead: number, side: number, up: number): PacedWave => (
  { type: 'dustBunny', count, formation: 'line', formationOrigin: { ahead, side, up, onLook: true }, formationSpread: 1.5, scale: 1.6 }
)
/** After the opening's own rows (#2515, the roster's): into the dark cave and out to Alaska, over the climb out of the pit, a row a second from 35 s round the helix's pan onto the Medusa (a spot is in view for about a second, and a row is shootable 1.4 s after its second, #2541), and beside her in the fight. Each row starts with its seconds. */
const HUNG_DUST = ([
  [[13], 1, 700, 0, 60],
  [[18], 2, 1000, 0, 60],
  [[19], 2, 700, 0, 60],
  [[34], 3, 1000, 0, 260],
  [[35], 4, 700, -150, 160],
  [[36], 2, 500, -300, 160],
  [[37], 3, 500, -500, 160],
  [[38], 2, 700, -150, 160],
  [[43, 50], 3, 600, 0, 160],
] satisfies [number[], ...Parameters<typeof hungDust>][]).map(([seconds, ...row]): [number[], PacedWave] => [seconds, hungDust(...row)])

/** The Magma Titan's company (#2423), thrown on `TITAN_THROWS`: near embers take hits off him, drakes circle just beyond him so shots still go to his crown. */
const TITAN_EMBERS = { type: 'emberWisp', formation: 'ring', ...over(650, 0, 130, 1.5) } as const
/** Those he throws in the fight: a ring an upright phone shows whole (#2511). */
const THROWN_EMBERS = { ...TITAN_EMBERS, formationSpread: 1, formationOrigin: { ahead: 600, side: 0, up: 130, onLook: true } } as const
const TITAN_DRAKES = { type: 'infernalDrake', count: 2, formation: 'line', formationSpread: 3, formationOrigin: { ahead: 1400, side: 0, up: 450, onLook: true }, releasedBy: 'titan:dive' } as const
/**
 * The lake heaving before he rises (#2470): embers out of its fountains, a ring behind the car, over the track it has ridden, then
 * one either side of that as the turntable turns the car to face them (#2495). Few of those, or the shots at them draw his fight out.
 */
const HEAVE_EMBERS = { ...TITAN_EMBERS, count: 4, releasedBy: 'titan:heave' } as const

const LEVELS: LevelConfig[] = [
  {
    id: 'level1',
    name: 'Theme Park',
    description: 'Pop my golden blimp',
    nightDescription: 'Pop my fireworks',
    order: 1,
    biome: 'themePark',
    rareSight: true,
    // 140 balloons and 10 balloon animals (2020) + their 30 loose balloons and 10 bunches (640, `balloonSplit.ts`) + the
    // Barker's Call's 442 (a fifth of the 170 balloons paid twice, `barkerCall.ts`) + the Golden Blimp's 5 golden balloons
    // and reward (bossSpecs.ts) + the 25 prize balloons its crew lob and it spills (`BLIMP_PRIZE`) = 4202, + tricks = 4762
    maxScore: 140 * 13 + 10 * 20 + 30 * 13 + 10 * 25 + (170 * 13) / 5 + 5 * 65 + 400 + 25 * 15 + 16 * 35,
    message: 'Well, that was easy...',
    nextLevel: 'level2',
    // The ride kit's classic (#863, `parkTrack.ts`): a station launch, a lift hill, camelbacks, past the Ferris wheel.
    ride: { ...PARK_LEVEL_RIDE, goldenTarget: { at: 20, side: -120, up: 30 } },
    goldenBalloons: 3,
    barkerCall: true,
    mechanics: { highStriker: true, blimpPrizes: true },
    ...withWavesAt(paceLevel({
      waves: [
        // Out of the station, lines across the midway (#1192): a row to sweep, not a hoop that reads as one bunch from the platform.
        // Near and low, so at GO big balloons hang beside and under the wave's sign, not behind it (#2297).
        { type: 'balloon', count: 20, waveLabel: 'Pop em!', formation: 'line', ...over(600, 0, 10, 1.6), weight: 3 },
        // Up the lift hill, a ring at 3, 7 and 10 s: the first in the great carousel's open middle (#2567), then up in the sky it
        // looks at, either side of the lift so its rails hide none of them. Each flies in before the last is popped; the 10 s
        // one is placed for the view over the top (#2412).
        { type: 'balloon', count: 10, waveLabel: 'Up they go!', formation: 'ring', formationOrigin: CAROUSEL_RING, formationSpread: 0.26, weight: 4 },
        { type: 'balloon', count: 10, formation: 'ring', formationOrigin: LIFT_RINGS, weight: 3 },
        { type: 'balloon', count: 9, formation: 'ring', formationOrigin: LIFT_RINGS, weight: 3 },
        // Then Vs spread wide (#1059): a ring seen edge-on down the track, or rings lined up behind each other, stacked
        // balloons in one aim circle. More balloons than the model player can pop before they slip away (`BALLOON_FLIGHT`),
        // and the last waves split so a few Vs are in view at a time, not the whole finale.
        // Eight of them hang in the Hall of Mirrors instead (#1369, `TUNNEL_BALLOONS_AT`).
        { type: 'balloon', count: 12, waveLabel: 'More Balloons!', formation: 'v', formationSpread: 4.5, weight: 2 },
        // Balloon animals (#1608): each pops into three loose balloons, a flurry to catch before they scatter out of view.
        { type: 'balloonAnimal', count: 5, waveLabel: 'Balloon Animals!', formation: 'line', formationSpread: 3, weight: 3 },
        { type: 'balloon', count: 8, formation: 'v', formationSpread: 4, weight: 3 },
        { type: 'balloonAnimal', count: 5, formation: 'v', ...over(600, 100, 60, 2), weight: 10 },
        // The Runaway Wheel (#1372, `runawayWheel.ts`): its gondolas spill prize balloons as it rolls from 30 s, a handful
        // flung from wherever it has got to at 31 s. A second spill wave slowed the pacing player's boss kill to 19.5 s (the
        // tow phase left the blimp unframed 55 s on, level1's pacing gate): `RAIL_RINGS` follow instead.
        { type: 'balloon', count: 8, spill: true, weight: 14 },
      ],
      boss: 'goldenBlimp',
    }), [RAIL_RINGS_AT, { type: 'balloon', count: 5, formation: 'ring', formationOrigin: RAIL_RINGS }], [[TUNNEL_BALLOONS_AT], { type: 'balloon', count: 8, tunnel: true }], [[LOOP_UP_AT], { type: 'balloon', count: 8, waveLabel: 'Loop the Loop!', loop: 'up' }], [[LOOP_DOWN_AT], { type: 'balloon', count: 8, loop: 'down' }], [[LOOP_OUT_AT], { type: 'balloon', count: 9, loop: 'out' }]),
    starThresholds: STAR_SHARES,
    environment: {
      hasTrees: true,
      treeCount: 120,
    },
  },
  {
    id: 'level2',
    name: 'Desert',
    description: 'Sand full of scorpions',
    nightDescription: 'Hit a falling star, if you can',
    order: 2,
    biome: 'desert',
    maxScore: 34 * 20 + 149 * 15 + 7 * 15 + 4 * 20 + 2 * 60 + 4 * 40 + 400 + 16 * 35, // 3100 (7 sand wakes unearthed, 4 scorpions buried) + the Giant Scorpion's claws, tail segments and reward (bossSpecs.ts) = 3780, + tricks = 4340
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
      // #1361: the two packs on the open sand, at the station and before the door, send some of theirs as sand wakes
      // (`wakes`), furrows ploughing in to their slots to be shot at the head before they surface.
      // #1364: the esses' second pack crosses the foot of the dune slip (`slip`): shoot the cornice's crack and it buries them.
      waves: [
        // From the platform the pack is specks and wakes still under the sand, so four stand in front of the station (#2297).
        { type: 'scorpion', count: 5, waveLabel: 'Incoming!', formationSpread: 3.5, wakes: 4, weight: 0.01 },
        { type: 'scorpion', count: 4, formation: 'line', formationOrigin: STATION_SCORPIONS, formationSpread: 2, weight: 0.01 },
        { type: 'crow', count: 4, formation: 'ring', ...over(500, 0, 150, 0.5), weight: 2 },
        { type: 'crow', count: 7, waveLabel: 'Over the Top!', formation: 'ring', ...over(290, 80, 80, 0.7), weight: 2 },
        { type: 'crow', count: 7, formation: 'ring', formationOrigin: { ahead: 450, side: 0, up: 60 }, weight: 3 },
        { type: 'crow', count: 9, formation: 'v', formationSpread: 3, weight: 2 },
        { type: 'scorpion', count: 5, waveLabel: 'Out of the Sand!', formationSpread: 5, wakes: 3, weight: 3 },
        { type: 'scorpion', count: 3, waveLabel: 'In the Tomb!', darkFloor: true },
        { type: 'scorpion', count: 3, darkFloor: true },
        { type: 'crow', count: 26, waveLabel: 'Haboob!', formation: 'v', formationSpread: 6, weather: 'sandstorm' },
        { type: 'scorpion', count: 3, darkFloor: true, weight: 2 },
        { type: 'crow', count: 26, formation: 'v', formationSpread: 6, weight: 5 },
        { type: 'crow', count: 9, waveLabel: 'More Crows!', formation: 'v', formationSpread: 3 },
        { type: 'scorpion', count: 4, formationSpread: 4, weight: 2 },
        { type: 'crow', count: 14, formation: 'v', formationSpread: 5 },
        { type: 'scorpion', count: 4, waveLabel: 'Dune Slip!', slip: true, weight: 2 },
        { type: 'crow', count: 12, formation: 'v', formationSpread: 5 },
        { type: 'scorpion', count: 3, formationSpread: 4, weight: 16 },
      ],
      boss: 'giantScorpion',
      bossAt: 34,
    }), [[27, 39, 41, 43], { type: 'crow', count: 5, formation: 'v', formationSpread: 5 }], [[45, 47], { type: 'crow', count: 5, formation: 'v', formationSpread: 3 }], [[31], { type: 'crow', count: 3, formation: 'v', formationSpread: 5 }], [[32], { type: 'crow', count: 2, formation: 'v', formationSpread: 5 }]),
    starThresholds: STAR_SHARES,
    environment: {},
    // The haboob (#1363) rolls in ahead of the sandstorm wave; the dune slip (#1364) buries its `slip` wave's scorpions.
    mechanics: { haboob: true, duneSlip: true },
  },
  {
    id: 'level3',
    name: 'Ocean',
    description: 'The Kraken wants you',
    nightDescription: 'Something bright swims under the rails',
    order: 3,
    biome: 'ocean',
    // Every jellyfish popped at full charge, four times its 24 (`jellyCharge.ts`): 4224 + the Kraken's 5 sucker pads and
    // reward (bossSpecs.ts) = 6050, + tricks = 6610
    // The shoal's seven fish count (#1614): the true maximum lets the hunter reach them; shooting it first saves the shoal, not score.
    maxScore: 44 * 24 * 4 + 34 * 25 + 23 * 12 + 5 * 60 + 400 + 16 * 35,
    message: 'Have you ever been alone in the middle of nowhere... And surrounded by enemies?',
    nextLevel: 'level4',
    jellyCharge: true,
    // The ride kit's (#865, `oceanTrack.ts`): a lift, a splashdown into a glass tunnel under the sea, through a sea arch.
    ...withWavesAt(paceLevel({
      waves: [
        // Up the lift and down the drop (0–10 s; up the lift they hang in the wreck's ribs, #2413, then lie on the sea over the crest), the sharks
        // three or four at a time round the glass tunnel (10–17 s, the first before the drop's last line is out of view), flying
        // fish waiting as a shoal over the launch's crest till a lone shark sets them off (17 s, #1614), then past the sea stacks the bloom: jellyfish lines, two more shark lines and
        // flying fish every few seconds (18–26 s), then sharks, jelly columns and flying fish on to the Kraken (fish the last line, #2360: they stay in view round the
        // turn onto the second lift, where a chain ran out). The surfers come a line after the bloom, once the Rogue Wave stands up. From 19 s there are more than the rider can
        // shoot, so what it misses dives (`SEA_DIVE`) and a clean run is a skill (#1186). A jelly takes three shots (Charge the
        // Jelly, #1374), so the lines are fewer than before it (lift lines of 7, fish lines of 12) and the bloom's jellies are
        // spread 8: what the rider leaves charging stays on screen, and more put four in one aim circle (`challenge` bunching).
        // Jelly lines of three, each jelly worth 24 (a line pays what a line of four did, `scoreBand.ts`), and fish lines
        // spread 5 (#2171): at 3 hits a second the rider pops a jelly a second, so lines of five dived unshot and a line's
        // far end never came into view (the 21 Dec review: 47 of 107 hit, 46%, the lowest level).
        // The first jelly column comes before the sharks (24 s): an upright phone sees little of a line (#2618).
        // Through the arch and the corkscrew (27-38 s) jellies hang by the rails ahead, the middle of the view whichever way up the car
        // is, and fish close it at 35 s: a jelly left charging then draws the shots the Kraken needs before its eye leaves the view (~52 s).
        // Fish with the first jellies, out in front of the station: a jelly takes three shots, so the ride's first shot would pop nothing (#2297).
        { ...jellyColumn(-34), weight: 0.01, waveLabel: 'Into the Deep!' }, { ...flyingFish(4, 1.99), ...over(450, 0, 0, 2) }, jellyColumn(34), jellyColumn(-34), jellyColumn(34),
        jellyfishLine(3, 7), jellyfishLine(3, 7, -1, 1),
        shoal(4, 1, 1.5, 'Sharks!'), shoal(4, -1), shoal(4), shoal(3, -1), shoal(3), shoal(4, -1), FISH_SHOAL,
        jellyfishLine(3, 8, 1, 1.5, 'Jellyfish Bloom!'), jellyfishLine(3, 8, 1, 1.5), SURFERS, flyingFish(5, 2),
        jellyfishLine(3, 8, 1, 1), { ...jellyColumn(40, 450, 10, 3, 4), weight: 1 }, shoal(3, 1, 2), { ...ROLL_JELLIES, weight: 1 }, shoal(4),
        { ...jellyColumn(-40, 300, 10, 3, 4), weight: 2.7 }, { ...ROLL_JELLIES, weight: 1.3 }, { ...flyingFish(4, 14.5), ...ROLL_FISH },
      ],
      boss: 'kraken',
      bossAt: 38,
      // A pair over the sea, one in his grip as the car goes under (nothing was in view there till his eye came round, #2514), one under
      // the sea below the rails, where the rider looks from 47 s, and one beside his eye as the car climbs out.
    }), [[35], { ...flyingFish(3, 1), ...ROLL_FISH }], [[41], jellyColumn(50, 400, 10, 2, 4)], [[43], jellyInGrip(2, 0, 10)], [[45], jellyColumn(35, 280, -44, 2, 1)], [[47], jellyInGrip(1, 40, 40)]),
    starThresholds: STAR_SHARES,
    environment: { hasWater: true },
    mechanics: {
      /** The corkscrew threads it (#865). */
      seaArch: true,
      /** Out to sea down the south channel, past the drawn terrain, dead ahead as the car tips over the first drop (~12 s). */
      whale: { startSeconds: 11, lead: 4000, aim: 0.2 },
      /**
       * Free the Whale (#1380): netted beside the glass tunnel, its floats a bonus to shoot. At the tunnel's corner, seen
       * dead ahead from the splashdown, on its outside (where the track turns away), its centre 2 over the rails (the
       * tunnel's floor is ~20 under the sea, the seabed ~20 under that).
       */
      whaleRescue: { at: 0.55, side: 1, offset: 45, up: 2 },
      /**
       * The Maelstrom (#1378): it opens as the car rolls through the sea arch, out in the lagoon to the left of the second
       * lift, in front of the rider from the lift to the fight run, and the Kraken's first tentacle rises out of its eye.
       */
      maelstrom: { x: 170, z: -30, openSeconds: 31, fullSeconds: 38 },
      /** Out of the glass tunnel and up the camelback's chain, it towers over the ride and breaks open under the car at the crest (~24.5 s). */
      rogueWave: { crestSeconds: 24.5 },
    },
  },
  {
    id: 'level4',
    name: 'Antarctica',
    description: 'Snowmen hurl snowmen',
    nightDescription: 'A ribbon falls off the northern lights',
    order: 4,
    biome: 'arctic',
    rareSight: true,
    maxScore: 8 * 15 + 102 * 15 + 40 * 20 + 12 * 35 + 2 * 60 + 400 + 16 * 35, // 2870 (scouts, skuas, snowmen, brutes) + the Yeti's fists and reward (bossSpecs.ts; snowballs and thrown snowmen are bonus kills) = 3390, + tricks = 3950
    message: "You've made it! Congrats!",
    nextLevel: 'level5',
    // The Mammoth in the Glacier (#1383): shoot the ice block on the helix's approach and the mammoth leads the car through the
    // brutes. The shelf break (#1384): at the airtime crest the ice shelf cracks into floes and black water for the rest of the run.
    mechanics: { mammoth: true, shelfBreak: true },
    // The ride kit's (#866, `arcticTrack.ts`).
    ...withWavesAt(paceLevel({
      waves: [
        // A small wave every ~2 s (#937), so no stretch of the storyboard rides empty: scouts by the rails from the station, skuas
        // in single file up the frozen wave's barrel over the lift (#2568), then wheeling off its open side (#1060) and off the
        // crest, snowmen thawing out of the ice cave's walls, skuas out of it,
        // snowmen with the blizzard, then skuas up onto the ridge, where it hid every snowman, snowmen over the airtime
        // crest, and skuas down the helix, whose glacier wall hid the brutes, the last ring of ten beside the brutes to
        // the Yeti. A snowman falls to one hit, but more come than a player can shoot (about four a second against three)
        // and each sinks back into the snow soon after it is seen (#1059).
        snowmen({ type: 'snowmanScout', count: 8, waveLabel: 'Scout Party', ...over(420, -50, 0, 1.1), weight: 0.6 }),
        skuaFile(5, 350, 0, 30, 3, 1.4, 'Skuas!'),
        // Wide rings, or they bunch in one aim-assist circle with the file ahead (#2568).
        skuas({ formationSpread: 2.3 }),
        skuas({ formationSpread: 2.3, weight: 3.5 }),
        // A second before the drop's files: the Rapid gun has shot the rings by the crest (#2618).
        skuas({ count: 3, formationOrigin: { ahead: 380, side: 0, up: 20, onLook: true }, formationSpread: 1.6, weight: 1 }),
        // In single file down the first drop, and on through the cave's mouth: pitched down the dive, the rider's frame holds nothing farther
        // than ~200 units ahead, so everything off the rails' line leaves the top of it (#937, #2568).
        skuaFile(6, 300, 0, 20, 1.9, 0.05),
        // Beside the rails and under them where the car is still pitched at the floor (#2568): two at the foot of the drop, four close together over its crest (#2618).
        skuaFile(2, 560, 26, -10, 1.9, 0.05),
        skuaFile(4, 380, 26, -10, 0.8, 1.8),
        skuas({ count: 4, formationSpread: 2.3, weight: 1 }),
        // The Thaw (#1382): the cave's snowmen are frozen in its walls and break out onto its floor as the car comes.
        { type: 'snowman', count: 9, breakOut: true, weight: 2.6 },
        skuas(),
        // The blizzard builds from its wave up the ridge for 7 s to its height over the top, holds through the airtime
        // crest and blows out as the shelf breaks under it (#1384, `biomes/arctic/shelfBreak.ts`).
        snowmen({ waveLabel: 'Snowmen Incoming!', weather: 'blizzard', weatherPulse: { riseS: 7, holdS: 2, fadeS: 1.5 }, weight: 0.5 }),
        // A ring up on the ridge ahead of the blizzard's snowmen, for the stretches up it that had nothing to shoot (#1145).
        skuas({ count: 6, ...over(300, 100, 120, 1) }),
        skuas({ weight: 1.5 }),
        skuas({ count: 5 }),
        // Five each: eight of the snowmen come with the brutes instead, for them to throw (#1609).
        snowmen({ count: 5, weight: 0.2 }),
        // Straight ahead off the ridge's dip (25-26 s, #2564): it hid everything for over a second, a hair short of a lost chain.
        skuas({ count: 3, formationOrigin: { ahead: 350, side: 0, up: 40, onLook: true }, weight: 0.8 }),
        // The skuas after them come two seconds sooner: the snowmen sank before they flew in, 1.4 s with nothing to shoot (#2122, #2564).
        snowmen({ count: 5, weight: 1.2 }),
        // Straight ahead as they fly in, or an upright phone has nothing until the helix turns to them (#2564).
        skuas({ formationOrigin: { ahead: 500, side: 0, up: 100, onLook: true }, weight: 2.4 }),
        // Two fewer in each of these for the four up the valley at 36 s (`VALLEY_SKUAS`).
        skuas({ count: 6, weight: 1.8 }),
        skuas({ count: 10, formationSpread: 2, weight: 2.1 }),
        // The brutes rise ahead of the car round the helix's outer floor, where the Mammoth in the Glacier
        // (#1383), once shot free, leads the car through them (`biomes/arctic/mammoth.ts`).
        snowmen({ type: 'snowmanBrute', count: 12, waveLabel: 'Brutes!', ...over(220, 125, 0, 0.7), weight: 10.5 }),
      ],
      boss: 'yeti',
    }),
    // Throws allies (#1609): snowmen among the brutes, arriving with them, for them to hurl at the car (`bruteThrow.hot.ts`).
    [[33], { type: 'snowman', count: 8, formation: 'line', formationSpread: 3 }], [[36], VALLEY_SKUAS], [YETI_SKUAS_AT, YETI_SKUAS], [[47], YETI_CLINGERS]),
    starThresholds: STAR_SHARES,
    // Big dark snowballs against the snow; Flash Freeze (#1381): its kills stand as ice that stops a shot.
    combat: { bulletColor: '#000000', bulletSize: 40, freeze: true },
    environment: {
      hasTrees: true,
      treeCount: 80,
    },
  },
  {
    id: 'level5',
    name: 'Inferno',
    description: "Pop the volcano's cork, then ride backwards",
    nightDescription: 'The volcano blows rings of blue fire',
    order: 5,
    biome: 'volcanic',
    // 3660 + the Magma Titan's vents, heart and reward (bossSpecs.ts) = 4340, + "Uncorked!" (the volcano's plug, #1379) = 4460, + tricks = 5020
    maxScore: 130 * 12 + 20 * 18 + 24 * 35 + 15 * 60 + 3 * 60 + 500 + 16 * 35 + UNCORKED.score,
    message: 'You conquered the Inferno!',
    nextLevel: 'level6',
    // The ride kit's (#867, `infernoTrack.ts`).
    ...withWavesAt(paceLevel({
      waves: [
        // A wave to each stretch of the storyboard (weights in seconds of the 45 s wave span), so no element rides empty
        // (#937): the tube, up the lift, its top at the volcano's flank, the drop tower, out of the cone, the camelbacks,
        // then the turntable, where what is left stands along the track the car faces once it turns. Spread so no more than two sit
        // in one aim-assist circle (#1059): spirals 3x their formation's spacing (the one inside the ribs 1x), imp and golem
        // lines 4x (the last 3x), the later drakes' `v`s 3x; a column stays single file on the rails, so the exit hole's come as
        // two columns a second or so apart (the tube's is 6 long at 3.5x: closer, the first
        // two seconds are one bunch; wider, its last fly in among the next spiral). The climb's embers fly in the dead dragon's jaws and round the inside of its ribs, its bones hiding what is further out (#2519). Most waves a full
        // group (12 embers, 7 in a line, 9 in a `v`), so each lasts
        // until the next is in view: a player clears about 3 a second, and what it leaves goes (`slipAway.hot.ts`). The base score
        // sat on the challenge ceiling (80% of max on CI, #1254), so points moved from what a player always clears to what it
        // can't: the climb's spirals carry 39 and the Eruption 18 (more than a player clears before they rise),
        // while the last golem lines are 4 each (pacing step: base 70%).
        // The Eruption rises out of the cone over the drop tower, low enough to be seen through the flank's hole, as the last
        // near embers leave the top of the frame on the approach to it (a second sooner than it was, the same spot), and a column
        // runs down the rails into the entry hole between them, the one place the flank leaves in view there, 10 long so the
        // climb's end never runs dry (1.4x apart, or three sit in one aim-assist circle), and only 6 imps after it, or the rider is still shooting them when the plug's seams want shooting (#2325); the imps
        // come as the car stops on the drop tower's top, across the cone's floor straight ahead of it (`ahead` past where the track
        // leaves the view, so they stand where the rider looks, #2174: placed along the track they stood under the car, out of
        // sight, and the hold showed a bare wall for 1.4 s), shot through the hold and the fall; a spiral straight down the
        // track ahead of the exit hole, then a column through it (single file down the rails, the one
        // shape the rider sees in there), coming a second sooner so it is in view as the car turns at the floor, the eruption's embers still flying in (#2174),
        // then the imps out on the plain, a little sooner than they were, as the first golem line is shot (#2174: a second with nothing
        // on the first camelback). From the camelbacks on, each golem line or `v` of drakes is in view before the last
        // is shot, so a 5x chain holds until the Titan's tell holds it (#2258).
        // The tube's own wave is a column too: anything off the rails' line is in the rock.
        { type: 'emberWisp', count: 6, waveLabel: 'Embers Rise!', formation: 'column', formationSpread: 3.5 },
        { type: 'emberWisp', count: 8, formation: 'spiral', formationSpread: 3 },
        { type: 'emberWisp', count: 4, formation: 'column', formationSpread: 4, formationOrigin: EXIT_EMBERS, weight: 2 },
        { type: 'emberWisp', count: 13, formation: 'spiral', formationSpread: 3, weight: 3 },
        { type: 'emberWisp', count: 6, formation: 'spiral', formationOrigin: EXIT_EMBERS, weight: 3 },
        { type: 'emberWisp', count: 14, formation: 'spiral', formationSpread: 3, formationOrigin: NEAR_EMBERS, weight: 2 },
        { type: 'emberWisp', count: 10, formation: 'column', formationSpread: 1.7, weight: 2 },
        { type: 'emberWisp', count: 18, waveLabel: 'Eruption!', releasedBy: UNCORKED.event, formation: 'spiral', ...over(300, 0, 100, 4.5), weight: 3 },
        { type: 'fireImp', count: 6, waveLabel: 'Imps Attack!', formation: 'line', formationSpread: 2, formationOrigin: TOWER_IMPS, weight: 3 },
        { type: 'emberWisp', count: 10, formation: 'spiral', formationSpread: 3, formationOrigin: EXIT_EMBERS },
        { type: 'emberWisp', count: 4, formation: 'column', weight: 0.75 },
        { type: 'emberWisp', count: 4, formation: 'column', weight: 0.75 },
        { type: 'fireImp', count: 7, formation: 'line', formationSpread: 4, weight: 0.5 },
        { type: 'infernalDrake', count: 3, waveLabel: 'Drakes Descend!', formation: 'v' },
        { type: 'lavaGolem', count: 7, waveLabel: 'Golems Awaken!', formation: 'line', formationSpread: 4, weight: 1.8 },
        { type: 'fireImp', count: 7, formation: 'line', formationSpread: 4, weight: 0.8 },
        { type: 'lavaGolem', count: 5, waveLabel: 'Golems Return!', formation: 'line', formationSpread: 4 },
        { type: 'lavaGolem', count: 4, formation: 'line', formationSpread: 4 },
        { type: 'infernalDrake', count: 3, formation: 'v', formationSpread: 3, weight: 1.2 },
        { type: 'lavaGolem', count: 4, formation: 'line', formationSpread: 4, weight: 1.6 },
        { type: 'lavaGolem', count: 4, formation: 'line', formationSpread: 3, weight: 0.7 },
        { type: 'emberWisp', count: 4, formation: 'column', formationOrigin: TURN_EMBERS, weight: 0.3 },
        { type: 'infernalDrake', count: 3, formation: 'v', formationSpread: 3, weight: 0.1 },
        { type: 'emberWisp', count: 6, formation: 'ring', formationSpread: 6, formationOrigin: TELL_EMBERS, weight: 11.8 },
      ],
      boss: 'magmaTitan',
    }), [[37], { ...HEAVE_EMBERS, count: 8 }], ...[350, -350].map((side): [number[], PacedWave] => [[39], { ...HEAVE_EMBERS, count: 2, formationOrigin: { ahead: 600, side, up: 130, onLook: true } }]), [[41], { ...THROWN_EMBERS, count: 4, releasedBy: 'titan:pound' }], [[44], { ...THROWN_EMBERS, count: 5, releasedBy: 'titan:pound' }], [[41], { ...THROWN_EMBERS, count: 2, releasedBy: 'titan:dive' }], [[41], { ...TITAN_DRAKES, releasedBy: 'titan:pound' }], [[41, 48], TITAN_DRAKES]),
    // The crater's lava bombs (#1377), each into the thickest knot of enemies ahead: two up the lift among the ember spirals, six
    // over the plain's golems and drakes, the last landing as the Magma Titan arrives (each flies `LAVA_BOMB.flightS`, 4 s).
    // Two are the drakes' (#1387), the 27 and 29 s bombs, each flung short of the rails unless the rider shoots it first, and
    // before the Titan's banner (#2258: the 31 s one landed under it and took the chain into the fight). Not the 26 s bomb
    // (#2174): its drake carried it over the camelbacks, in view half a second behind the nearer golems, and broke every chain.
    // The plug (#1379) on the cone's wall blows to start the eruption; the Overflow (#1386): the lava rises over the plain
    // from 22 s to 40 s, round the rails, after the plug blows.
    mechanics: {
      lavaBombs: { at: [4, 11, 23, 25, 27, 29, 32, 35], caught: [27, 29] },
      volcanoPlug: true,
      overflow: true,
    },
    starThresholds: STAR_SHARES,
    environment: {
      hasTrees: true,
      treeCount: 60,
    },
  },
  {
    id: 'level6',
    name: 'Climbing Gym',
    description: "Spare the climbers, shoot Medusa's snakes",
    nightDescription: 'Somebody hung up a mirror ball',
    order: 6,
    biome: 'gym',
    rareSight: true,
    // The pests (the 25 of `HUNG_DUST`, 3 rats and 4 dust bunnies of her stare and the V8’s 12 rats included) + the Medusa’s eight snakes and reward (bossSpecs.ts)
    // + 13 climbers saved at 25 (belay duty, #1391, `BELAY.saveBonus`) + the catch (#1393, `THE_CATCH`) = 3944, + tricks = 4504
    maxScore: 59 * 15 + (14 + 30 + 25 + STARE_DUST) * 12 + (26 + 12 + STARE_RATS) * 18 + 8 * 15 + 8 * 50 + 500 + 13 * 25 + 16 * 35 + THE_CATCH.score,
    message: 'You sent the Climbing Gym!',
    nextLevel: 'level7',
    // Authored from Alex's blockout (#514), the ride rebuilt from the ride kit's storyboard (#700, `gymTrack.ts`).
    // Every enemy is a gym pest: no birds indoors (#664). Climbers are bystanders (#518): the first wave brings some, to
    // teach the don't-shoot rule from the start.
    // The opening (#2515): the seven first roster rows hang dust in the Arch, past it, and where the turn out of it and the climb look, so
    // both sizes always have something to shoot. One row hangs off to the side at GO, hidden until the turn: a player who
    // shoots the nearest can't use it up early. An enemy takes three of the run's random draws whatever its wave, so with the
    // dust before the rats kept at 44 every later wave keeps its seeded places; the weights before them are seconds.
    // The waves follow the storyboard (#768): dust from
    // 7 s round the Flame's top and up in its fire's updraft (#945, the gym's `perch`), in sight on the climb to it and all
    // through the roll across it, two rows hung over the roll at 8 and 9 s, and two hung past it at 6 s (#2205: perched pests are out of sight from the station, so a
    // car still there at 10 s, as in the smoke's ride shot, had two far ones to shoot), rats in the
    // Training Area's dark cave (11 s, as the last of the dust is shot) and on the mats after it,
    // 14 so some are still ahead on the U-turn out of the cave (#1038, #1039), nine lanternflies at 15 s on
    // the cave's roof the car rides under, seven of them at once so the banner has a swarm under it (#2127), then the
    // lanternflies (#575), 37 of them from 16 s (#1187; nine went to the V, #2205, to keep the level under 4 a second, two to 27–29 s, #2296),
    // their swarm in groups landing one after another, the first two six strong (#2127),
    // the first on the cave's roof as the scouts are shot, then on the Starr the car looks at on
    // its way out of the cave, then on the Alaska walls beside the climbing car, each where the
    // rider looks as it lands (`placeWallSwarm`), then on the roof the car looks up into as it rolls over the top (#948),
    // the last ones on the Starr and the Shield the car looks at from the Shield's top and on the auto belay's fall
    // (#957), six more from 23 s in two groups between the swarm's (#1187: the climb had a second and a half with
    // nothing to shoot; #2141: a second earlier, so the swarm's last are still being shot), and the pack, twelve of them so
    // more are in sight on the way down into the pit, from 25 s, as the last lanternflies are shot (#1033), four of them,
    // four lanternflies at 27 s past the headwall (#2296: one far one was all there was at 28 s) and three at 29 s while the
    // car waits on the Shield's top (#2260: nothing to shoot there for 0.9 s; five of the pack's rats went to them), then eight more rats at 33 s as the car turns up out of the pit, sitting on
    // the pit's crash pads (#1394: shoot a pad's buckle and its rats fly, `crashPads.ts`), and dust hung ahead over the climb out and round the helix
    // (`HUNG_DUST`, #2416).
    // Shoot the V2 sign and the V8 way round (#702) brings its own rats (#720): from 19 s, once the sign is shot (it can be
    // until the car reaches it, ~20 s), they line the branch ahead (ridden 20.2–22.5 s), and only that run meets them.
    // A skill again (#1059): the dust and the rats come a few at a time (the perch's 13 in two, the mats' 14 in two),
    // spread twice to three times as wide, as do the lanternflies' groups, and they leave if not shot in time (`DUST_DRAUGHT`,
    // `MAT_DIVE`), so a missed one is a lost score.
    // Belay duty (#1391, `combat/belay.ts`): a pest that lands near a climber goes for them instead, a save if shot in time
    // and a whipper (the combo) if not; climbers come with the start's dust, the mats' rats, the lanternflies landing on
    // Alaska beside the climbing car (23 s) and the pack.
    // Her stare lets `STARE_WAVES` loose as her eyes open (#1892): the stone catches them where they land, one hit each. They wait
    // from her fight's first second.
    ...withWavesAt(paceLevel({
      waves: [
        { type: 'dustBunny', count: 4, waveLabel: 'Chalk Dust!', weight: 0.01, formationSpread: 2, bystanders: { type: 'climber', count: 4 } },
        { ...hungDust(2, 560, 0, 90), weight: 0.01 },
        { ...hungDust(3, 1000, 0, 140), weight: 0.01 },
        { ...hungDust(3, 1200, 220, 110), weight: 0.97 },
        { ...hungDust(3, 700, 450, 160), weight: 2 },
        hungDust(3, 700, 0, 160),
        hungDust(3, 700, 0, 160),
        { ...hungDust(3, 700, 0, 160), waveLabel: 'Dust Bunnies!' },
        { type: 'dustBunny', count: 2, formation: 'line', formationOrigin: { ahead: 900, side: 0, up: 60, onLook: true }, formationSpread: 3 },
        { type: 'dustBunny', count: 7, perch: true },
        hungDust(3, 700, -150, 160),
        hungDust(2, 700, -150, 160),
        { type: 'dustBunny', count: 6, perch: true },
        { type: 'rat', count: 7, waveLabel: 'Rats on the Mats!', weight: 2, formationSpread: 3, bystanders: { type: 'climber', count: 3 } },
        { type: 'rat', count: 7, weight: 2, formationSpread: 3 },
        { type: 'lanternfly', count: 9, formationSpread: 3, swarmLead: [7] },
        { type: 'lanternfly', count: 37, waveLabel: 'Lanternflies!', weight: 7, formationSpread: 2.5, swarmLead: [6, 12] },
        { type: 'lanternfly', count: 6, weight: 2, formationSpread: 2, bystanders: { type: 'climber', count: 3 } },
        { type: 'rat', count: 4, waveLabel: 'The Pack!', weight: 2, formationSpread: 3, bystanders: { type: 'climber', count: 3 } },
        { type: 'lanternfly', count: 4, weight: 2, formationSpread: 4.5 },
        { type: 'lanternfly', count: 3, weight: 4, formationSpread: 2 },
        { type: 'rat', count: 8, waveLabel: 'Crash Pads!', weight: 12, formationSpread: 3, pads: 8 },
      ],
      boss: 'medusa',
      branch: { type: 'rat', count: 12, waveLabel: 'Pad Rats!', at: 19 },
    }), ...HUNG_DUST, ...STARE_WAVES),
    starThresholds: STAR_SHARES,
    environment: {},
  },
  {
    id: 'level7',
    name: 'Neon Metropolis',
    description: "The power goes out, the drones don't",
    order: 7,
    biome: 'city',
    rareSight: true,
    // 154 drones (15 of them the Helicopter's escorts, 15 the fill rings, 16 the stragglers, 9 the start line and the climb) and 26 bots, 2830, + 52 drones shot blind (the V's, the lift rings' and
    // the drop rings' but their spotters, #1404), 520, + 2 repair drones and the 4 bots their kits rebuild (#1613), 130,
    // + the Helicopter's searchlight, tail rotor and reward (bossSpecs.ts) = 4000, + tricks = 4560
    maxScore: 154 * 15 + 26 * 20 + 52 * 10 + 2 * 25 + 60 + 60 + 400 + 16 * 35 + 40 * REPAIR.kits,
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
    // V, the lift rings and most street rings each hang where that second of the ride has the street open (`over`, #2508). A ring every two seconds from 14 s to the last at 33 s, after two lift rings and Street March (#1185),
    // and two seconds after Street March, three after Lockdown, so two waves don't stand one behind the other down the street (bunching). Spotted! (#1404): the V, the lift rings and the drop rings each hunt
    // with a spotter, its searchlight sweeping across the car: once it finds the car the squad climbs out a second later,
    // and shot first it leaves the squad blind (`entities/spawning/surveillance.ts`); the street rings keep `DRONE_FLEE`'s timer.
    // Each wave is more than a player at three hits a second clears before the next arrives, so the frame doesn't empty between them:
    // rings of nine and a longer Street March once Alex found it easier than the others (#1734, #1753), and escorts in the fight.
    // paceLevel reads the weights as shares of `waveSpan`; they sum to it (45 s), so each is the seconds to the next wave.
    ...withWavesAt(paceLevel({
      waves: [
        // Each bot wave arrives with a repair drone over its street (#1613, `botRepair.hot.ts`): shot first, its bots stay down.
        { type: 'billboardBot', count: 12, waveLabel: 'Billboard Bots!', formationSpread: 4, within: [60, 1700], repairCrew: 1, weight: 0.4 },
        { ...START_LINE, weight: 0.6 },
        { type: 'hoverDrone', count: 9, waveLabel: 'Drones Incoming!', formation: 'v', ...over(450, 120, 60, 3.2), spotter: true },
        { ...FILL_RING },
        { type: 'hoverDrone', count: 7, waveLabel: 'Surveillance Ring!', formation: 'ring', weight: 2.99, formationSpread: 2.5, spotter: true },
        { ...FILL_RING, ...over(330, 120, 30, 1.4), weight: 0.01 },
        { type: 'hoverDrone', count: 8, waveLabel: 'Rooftop Patrol!', formation: 'ring', weight: 2, ...over(550, 60, 130, 1.4), spotter: true },
        { type: 'hoverDrone', count: 6, formation: 'ring', weight: 2.5, ...over(400, -60, 130, 2), spotter: true },
        { ...FILL_RING, ...over(280, -60, 90, 0.9), weight: 1.5 },
        { type: 'billboardBot', count: 14, waveLabel: 'Street March!', weight: 2, formationSpread: 2, repairCrew: 1 },
        { ...NEAR_RING, ...over(180, 0, 60, 2.4), waveLabel: 'Street Sweep!', weight: 2, count: 7 },
        { ...DROP_RING, ...over(330, 120, 10, 2), weight: 2, count: 7 },
        { ...DROP_RING, ...over(230, 60, 130, 1.3), weight: 1.99, count: 7 },
        { ...FILL_RING, ...over(230, -60, 180, 2.5), weight: 0.01 },
        { ...DROP_RING, ...UNDER_DECK, weight: 2, count: 7 },
        { ...DROP_RING, ...over(200, 90, 130, 3.2), waveLabel: 'Lockdown!', weight: 2.99, count: 9 },
        { ...FILL_RING, ...over(330, 0, 240, 2.5), weight: 0.01 },
        { ...NEAR_RING, ...over(380, 0, 10, 4.5), weight: 2, count: 9 },
        { ...NEAR_RING, ...over(330, 120, 130, 2.5), weight: 2, count: 9 },
        // The last three rings are short: the towers hid most of them, so their drones come as the stragglers (#2259, #2291, #2461)
        { ...NEAR_RING, ...over(230, 60, 130, 2.5), count: 5 },
        // Round the helix's first turn, as the street rings run out (#2461)
        { ...NEAR_RING, ...over(230, 0, 30, 1.4), count: 2 },
        { ...NEAR_RING, weight: 2, count: 5 },
        { ...NEAR_RING, ...over(330, -60, 30, 2), weight: 12, count: 2 },
      ],
      boss: 'helicopter',
    }), ...STRAGGLERS, ...ESCORTS, [[48], CLIMB_RING]),
    starThresholds: STAR_SHARES,
    // Grid Down (#1406, `city/grid.ts`): at the airtime crest (26 s) a substation down the street ahead arcs, "Grid Down!",
    // and the power fails in a front across the city and past the car; the enemies are the brightest things left, and
    // the city comes back on from where the Helicopter falls.
    environment: {},
    mechanics: { gridDown: true },
  },
  {
    id: 'level8',
    name: 'Jungle Ruins',
    description: 'Toucans up top, plants that bite below',
    nightDescription: 'The fireflies have made a moth',
    order: 8,
    biome: 'jungle',
    maxScore: 202 * 15 + 2 * 45 + 4 * 60 + 500 + 7 * 30 + 125 + 16 * 35, // 168 toucans, 10 snapjaws and 24 temple spiders, 3030, + 2 spider clutches burst (45 each, #1612) + the Temple Guardian's chest glyphs, eyes and reward (bossSpecs.ts) = 3860, + the shrine's 7 masks (`SHRINE_MASK`) and the 5 creepers (`OVERGROWTH_BONUS`) = 4195, + tricks = 4755
    message: 'You cleared Jungle Ruins!',
    nextLevel: 'level9',
    // Overgrowth (#1415): creepers across the rails in the cut and the east valley; shoot the knot or the car is snagged.
    // Shut the falls (#1416): shoot the sluice gate's glyph and the car rides behind dry falls into a shrine of masks.
    // The rope bridge (#1417) beside the jump, which its `bridge` wave crosses.
    mechanics: { overgrowth: true, sluice: true, ropeBridge: true },
    // The ride kit's storyboard through the valleys (#1009, `jungleTrack.ts`), shipped in the jungle world's chunk.
    // Toucans in rings ahead of the rider (0 s the station, 2 and 3 s the turn onto the lift, 5 and 8 s the lift, 11 and 12 s
    // the crest and drop), each where neither the giants' crowns, the fig nor the hills hide it from a desktop or an upright phone at that
    // second (`over`, #2562: a wide ring or spiral puts most of its birds behind them), each arriving as the last is shot down or
    // flies off unscored (`TOUCAN_FLEE`, ~3 s after the rider sees it).
    // The approach in its cut to the temple's west face has two waves of snapjaws (#1179, 16 and 18 s), rearing up
    // beside the track where its walls hide the toucans, near enough (`within`) that those hide few of them; they sink back unscored if not shot (`SNAPJAW_SINK`). Then
    // temple spiders (#1195): three on the west face round the passage's door (20 s), and a wave of three every second
    // through the dark passage (#1238, 21–25 s; the last at the door, #1504), on its side walls (`jungle/walls.ts` `passage-l` / `-r`), spread wide
    // along them: more than the model player's 3 hits a second piles them up where the walls meet down the passage,
    // one aim-assist circle. Toucans again out of the east door: a ring waiting past it, framed in the doorway from
    // 25.4 s (#2328; eight, to last to 28 s: a Night Ride has no shrine masks there, #2476), and a V behind the curtain (26 s), a pack of six temple spiders crossing the
    // rope bridge over the ravine (27 s, #1417, unlabelled: the curtain hides it then; shoot its two anchor ropes and it swings down into the gorge with them,
    // `jungle/ropeBridge.ts`), toucans over the jump (28 s), on the helix
    // (31 s) and into the boss's tell (33 s), small Vs over the rails round the helix up to its first window
    // (`HELIX_TOUCANS`, #2289, from 34 s: an upright phone had nothing from 35.6 to 36.5 s, #2328), then a few through the guardian's fight (`FIGHT_LEFT` / `FIGHT_RIGHT`, #1183; the left near enough the middle that an upright phone sees it, #2421),
    // for when its glyphs are shut: more take the rider's hits off it. The left's 45 and 47 s cover a
    // chest broken early and the wait after the first eyes (#2476).
    // The Flock's two point toucans carry spider clutches (#1612, `toucanCarry.ts`): flown across the lift and dropped on the
    // rails ahead, each hatches three temple spiders unless it is shot in the air.
    ...withWavesAt(paceLevel({
      waves: [
        // Half the first flock near, in the sky either side of the wave's sign: the trees hide most of a V from the platform (#2297).
        { type: 'toucan', count: 6, waveLabel: 'Toucans!', formation: 'line', ...over(500, -150, 250, 1.8), weight: 0.01 },
        { type: 'toucan', count: 6, formation: 'v', formationSpread: 2.5, weight: 1.99 },
        { ...toucans(8, 800, -450, -20, 1.3), waveLabel: 'Over the Canopy!' },
        { ...toucans(8, 300, 0, 0, 1.1), weight: 2 },
        { ...toucans(12, 900, 150, 0, 1.5), waveLabel: 'The Flock!', weight: 3, carriers: 2 },
        { ...toucans(9, 900, 300, 200, 1.2), weight: 3 },
        { ...toucans(9, 900, 0, 350, 2), waveLabel: 'Temple Run!' },
        { ...toucans(13, 900, 150, 200, 3), weight: 4 },
        { type: 'snapjaw', count: 5, waveLabel: 'Snapjaws!', within: [200, 900], weight: 2 },
        { type: 'snapjaw', count: 5, waveLabel: 'In the Undergrowth!', within: [400, 1200], weight: 2 },
        { type: 'templeSpider', count: 3, waveLabel: 'Temple Spiders!', formationSpread: 3 },
        { ...PASSAGE_SPIDERS, waveLabel: 'In the Dark!' },
        PASSAGE_SPIDERS,
        PASSAGE_SPIDERS,
        // Out at 24 s for the door at 26 s (#2328): nothing can be hit until its fly-in ends, and the doorway shows them from 25.4 s.
        { ...toucans(8, 420, -120, 5, 0.5), waveLabel: 'Down the Falls!', weight: 0.01 },
        PASSAGE_SPIDERS,
        PASSAGE_SPIDERS,
        { type: 'toucan', count: 9, formation: 'v', ...over(900, 0, 100, 3) },
        { type: 'templeSpider', count: 6, bridge: true },
        { ...toucans(15, 700, 0, 350, 1.6), waveLabel: 'The Whole Jungle!', weight: 3 },
        { ...toucans(10, 900, -150, 250, 1.2), weight: 2 },
        { type: 'toucan', count: 7, formation: 'v', ...over(500, -300, 150, 1.6), weight: 12 },
      ],
      boss: 'templeGuardian',
    }), [[34, 35, 36, 37, 38, 39], HELIX_TOUCANS], [[50, 55], FIGHT_RIGHT], [[45, 47, 53, 57], FIGHT_LEFT]),
    starThresholds: STAR_SHARES,
    // Fewer far trees than before #1193 and #1418: the triangles went to the undergrowth, the giants by the rails and the Bloom's nave.
    environment: { hasTrees: true, treeCount: 360 },
  },
  {
    id: 'level9',
    name: 'Sky Harbour',
    description: 'No ground up here, just kites and thunder',
    nightDescription: 'A ghost ship is out on the clouds',
    order: 9,
    biome: 'sky',
    // 148 kites and puffs paced and 8 in the fight (2340) + 10 sky mantas (#1344, 200) + Slip the Moorings' 8 crates and 4
    // raiders (220, scoring.ts) + the Kite Fortress's two storm lanterns and reward (bossSpecs.ts) = 3280, + the crosswind's
    // 240 (`crosswindBonus`: 24 "Read the Wind!" kills over its 12 s of gusts) = 3520, + six thunderheads (#1401, two in each
    // `merge` wave, `thunderheadBonus`: 25 each over the three puffs it ate) = 3670, + tricks = 4230
    maxScore: 156 * 15 + 8 * 20 + 4 * 15 + 2 * 60 + 400 + 240 + 6 * 25 + 16 * 35 + 40 * SKY_MANTAS.count,
    message: 'You cleared Sky Harbour!',
    nextLevel: 'level10',
    // The first ride off Harbour Island (#1172, `skyTrack.ts`), shipped in the sky world's chunk. Kite raiders on the
    // wind in Vs and spirals, swooping, alternating with storm puffs (#1173) in rings and lines, drifting and dodging,
    // ahead of the rider, then the Kite Fortress (#1755) rising out of the cloud sea ahead of the finale's run home. Both
    // enemies get away unscored soon after the rider sees them (`KITE_FLEE`, `PUFF_FLEE`), so a wave holds the view
    // ~4 s: one comes every 3 s (#1176; the weights sum to the 45 s span, so each is the seconds to the next), the last
    // at 33 s for the helix down, and 158 are more than a player clears as they come (`challenge`'s base score share).
    // Thunderheads (#1401): from the second puff wave on, a `merge` wave's puffs drift together in threes into thunderheads
    // (the first puff wave introduces the puff alone, before its gust).
    // Kite raiders in the Fortress's fight, a pair at a time: off each wing sail as its lantern breaks (#2460) and out of its
    // central cell (#1796), all `ROC_LAUNCH`. They fly in its slipstream further off than it is, so a 2 hits/s player's shots still go to its
    // lanterns and core, and it falls before the run ends (#2105).
    // Sky mantas (#1344) rise out of the hole once the clouds have parted, under the corkscrew (31 s) and the helix (33 s).
    ...withWavesAt(paceLevel({
      waves: [
        { type: 'kiteRaider', count: 9, waveLabel: 'Kite Raiders!', formation: 'v', formationSpread: 2.5, weight: 2 },
        { type: 'stormPuff', count: 8, waveLabel: 'Storm Puffs!', formation: 'ring', formationSpread: 3, weight: 3 },
        { type: 'kiteRaider', count: 9, waveLabel: 'The Squadron!', formation: 'v', formationSpread: 2.5, weight: 4 },
        { type: 'stormPuff', count: 10, formation: 'line', formationSpread: 3, weight: 3, merge: true },
        { type: 'kiteRaider', count: 22, waveLabel: 'Round the Islands!', formation: 'spiral', formationSpread: 3.5, weight: 3 },
        { type: 'stormPuff', count: 12, waveLabel: 'Into the Storm!', formation: 'line', formationSpread: 3, weight: 3, merge: true },
        { type: 'kiteRaider', count: 9, formation: 'v', formationSpread: 2.5, weight: 3 },
        { type: 'kiteRaider', count: 8, waveLabel: 'The Whole Harbour!', formation: 'ring', formationSpread: 3, weight: 3 },
        { type: 'stormPuff', count: 10, formation: 'line', formationSpread: 3, weight: 2 },
        { type: 'stormPuff', count: 12, formation: 'ring', formationSpread: 3, weight: 3 },
        { type: 'kiteRaider', count: 9, formation: 'v', formationSpread: 2.5, weight: 2 },
        { ...SKY_MANTAS, waveLabel: 'Sky Mantas!' },
        { type: 'stormPuff', count: 12, formation: 'ring', formationSpread: 3, merge: true },
        { ...SKY_MANTAS, weight: 12 },
      ],
      boss: 'stormRoc',
    }),
      // Straight ahead of the rider, for the seconds between waves that ran dry (#2618).
      [[3, 4], { type: 'stormPuff', count: 3, formation: 'line', formationSpread: 3, formationOrigin: { ahead: 450, side: 0, up: 40, onLook: true } }],
      [[10, 18, 20, 22], { type: 'kiteRaider', count: 3, formation: 'v', formationSpread: 2, formationOrigin: { ahead: 450, side: 0, up: 40, onLook: true } }],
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
    starThresholds: STAR_SHARES,
    // Slip the Moorings (#1399): the airship at the mast, shot free over the helix. The clouds part as the car lands the
    // jump gap (#1400): the rest of the ride hangs over the world below.
    mechanics: { moorings: true, cloudParting: true },
    environment: { hasTrees: false },
  },
  {
    id: 'level10',
    name: 'Haunted Mine',
    description: 'Pitch dark, but every shot lights up the bats',
    order: 10,
    biome: 'mine',
    rareSight: true,
    // 167 bats (12 of them roosting, each shot asleep for QUIET; 113 in the dark from the drift on with an "Echo!" each, #1410, #1411), 3 skeleton miners and 9 ghost lanterns (3 freed by the miners, `scoring.ts` `FREES`) (4010) + the Mine Wyrm's 4 back crystals and reward (bossSpecs.ts) + The Geode Sings! (#1413) = 4850, + tricks = 5410
    maxScore: 167 * 15 + 12 * 10 + 113 * 10 + 3 * 25 + 9 * 20 + 4 * 60 + 500 + 16 * 35 + GEODE_SINGS.score,
    message: 'You cleared the Haunted Mine!',
    nextLevel: null,
    // Every shot pings in the dark (Echo, #1410); the shift bell lights the cavern's dead lanterns and starts its machines
    // (the Ghost Shift, #1411, `biomes/mine/ghostShift.ts`); the geode's crystal sings when shot on the geode straight (#1413):
    // the cavern echoes and the boss is called. None of them runs in Boss Rush.
    mechanics: { singingGeode: true, echo: true, ghostShift: true },
    // The ride from the brief (#1341, `mineTrack.ts`), shipped in the mine world's chunk: the lamp room, the lift (5 s),
    // the shaft (8 s), the drift's swerves, the cavern low over the lake (21 s), the geode straight (34 s) and the helix
    // round the spire (38 s). Bats in swarms out of the dark, skeleton miners racing the car on the drift's side rail, then the Mine
    // Wyrm (#1337), blind, striking at the rider's echoes round the helix.
    // #1269: weights are seconds (45 over the wave span). A bat takes ~2.5 s to fly into view and the player clears a
    // flock in ~4, so a small flock comes every two seconds to the spire (31 s), each spread wide so no two share an aim
    // circle, and a ring of four every six seconds late in the Wyrm's fight (47, 53 s) (#1345; of seven they took every
    // shot the model player had, and the Wyrm never fell, #2028); more than the player can shoot (#1058). The miners and the ghosts
    // they free leave more alive in the drift, so its flocks fly wider (`challenge` bunching, #1339, #2563). Two roosts (#1610) hang
    // under the drift's sets ahead as the car runs it (9 and 15 s, the second on free sets past the first's, #1636; at 11 and 15 s, before it kept off them, their sleepers bunched three in an aim circle, #1058): shot near, each wakes into a swarm at the car.
    // The ride into the Wyrm (#2290): rings at 34 and 35 s, then a flock its tell drives out of the roof (`COLONY_FLEES`), near enough
    // that the car is past them by its first window, where any left would take the shots meant for its crystals.
    // The plunge's pour is listed first (#2563): a wave's place in the list seeds it, so there it leaves every other flock's seed alone.
    ...withWavesAt(paceLevel({
      waves: [
        { type: 'bat', count: 10, waveLabel: 'Bats!', formation: 'v', formationSpread: 3, weight: 2 },
        { type: 'bat', count: 8, formation: 'ring', formationSpread: 3.5, weight: 2 },
        { type: 'bat', count: 8, waveLabel: 'Up the Trestle!', formation: 'v', formationSpread: 3 },
        // Over the lift's crest, close and small (#2324): on the climb the seat looks up past the winding wheel, where an
        // upright phone had nothing to shoot for 1.9 s.
        { type: 'bat', count: 8, formation: 'ring', ...over(300, 0, 190, 1.2), weight: 2 },
        { type: 'bat', count: 8, waveLabel: 'Down the Shaft!', formation: 'spiral', formationSpread: 3.5, weight: 2 },
        // The skeleton miners (#1339) wait on the side rail beside the drift and race the car along it (9.8-15 s on the
        // ride). Where their carts sit follows the car (`minerRace.hot.ts`), not the wave's time: at 9 s they stand on the
        // rail's start, in the frame all the way down the shaft, so the banner names what the rider sees (#2257; at 10 s
        // it was all but over before they came).
        { type: 'skeletonMiner', count: 3, waveLabel: 'Skeleton Miners!', weight: 2 },
        // Six, not eight, in the drift's two flocks (#1610): its roosts are the rest.
        { type: 'bat', count: 6, waveLabel: 'Into the Drift!', formation: 'v', formationSpread: 4, echo: true },
        { type: 'bat', count: 6, formation: 'ring', formationSpread: 3.5, echo: true },
        { type: 'bat', count: 8, formation: 'v', formationSpread: 3, weight: 2, echo: true },
        { type: 'bat', count: 8, formation: 'ring', formationSpread: 5, weight: 2, echo: true },
        { type: 'bat', count: 8, formation: 'v', formationSpread: 3, echo: true },
        { type: 'bat', count: 9, waveLabel: 'The Crystal Cavern!', formation: 'spiral', formationSpread: 5.2, weight: 2, echo: true },
        // Small and up off the water (#2469): an upright phone passed by rings wide of the rails or half pressed onto the floor.
        batRing(4, 2.2, LAKE_FAR),
        // The Ghost Shift (#1411): the shift bell rings as the drift opens into the cavern and its cold lanterns catch down
        // the line, every other one freeing a ghost lantern (#1338) as it does (`breakOut`, `biomes/mine/ghostShift.ts`).
        { type: 'ghostLantern', count: 6, waveLabel: "Shift's On!", breakOut: true, weight: 2 },
        batRing(5, 2.2, LAKE_FAR, { waveLabel: 'Over the Lake!', weight: 2 }),
        batRing(4, 2.4, LAKE_FAR, { weight: 2 }),
        batRing(4, 2.2, LAKE_FAR, { weight: 2 }),
        batRing(8, 2.4, LAKE_NEAR, { waveLabel: 'The Whole Colony!', weight: 2 }),
        // Rings of 8 at most (#1458): a ring's radius is its spread whatever its count, so more on one circle crowd an
        // aim-assist circle.
        batRing(7, 2.4, LAKE_NEAR, { waveLabel: 'The Spire!' }),
        batRing(5, 2.2, GEODE_TURN, { weight: 13 }),
      ],
      boss: 'mineWyrm',
    }), [[39], roostPour('wyrm:plunges', 4, 700)],
      [[47, 53], { type: 'bat', count: 4, formation: 'ring', formationSpread: 6, echo: true }], [ROOSTS_AT, { type: 'bat', count: 6, roost: true }],
      [[34], batRing(5, 2.2, GEODE_TURN)],
      [[35], batRing(4, 2, GEODE_TURN)],
      [[36], { type: 'bat', count: 5, formation: 'ring', ...over(420, 0, 40, 2), releasedBy: 'wyrm:stirs', echo: true }],
      [[38], roostPour('wyrm:cracks', 5, 1100)]),
    starThresholds: STAR_SHARES,
    // The Ghost Shift (#1411): the cavern's dead lanterns and machines start as the car enters it, dark from there to the end.
    environment: { hasTrees: false, hasWater: false },
  },
]

export function getLevelConfig(id: string): LevelConfig | undefined {
  return LEVELS.find((l) => l.id === id)
}

export function getAllLevels(): LevelConfig[] {
  return [...LEVELS].sort((a, b) => a.order - b.order)
}

/** The level whose `nextLevel` is `id` (its star unlocks `id`); null for the first level or an unknown id. */
export function previousLevel(
  id: string,
  levels: readonly Pick<LevelConfig, 'id' | 'nextLevel'>[] = LEVELS,
): string | null {
  return levels.find((l) => l.nextLevel === id)?.id ?? null
}
