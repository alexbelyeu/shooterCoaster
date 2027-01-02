import type { LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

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
 * The Yeti's skuas (#2261), out past it so its fists are not hidden behind them. No more than these (#2321): three waves of four kept up to six
 * nearer than its fists for 8 s, and a player at 2 hits a second never beat it.
 */
const YETI_LEAD_SKUA = onLook('skua', 'ring', 1, 1, 1300, 0, 250)
const YETI_SKUAS: PacedWave = skuas({ count: 2, ...over(1500, 0, 250, 3) })
/** Once those are shot, before the clingers land (#3243), and as a beginner's last clinger goes (#3334). */
const LATE_YETI_SKUA = onLook('skua', 'ring', 1, 1, 1100, 0, 260)
/** Farther off than any of its stands: a player who shoots the nearest thing takes the Yeti first, so these are always a second target and cost its fight no shot; wide, or they bunch with `LATE_YETI_SKUA` (#3407). */
const FAR_YETI_SKUAS = onLook('skua', 'ring', 2.5, 2, 1600, 0, 280)
/** Over its shoulder at 55-57 s, where a beginner, who has not beaten it, had only its chest to shoot (#3301). */
const LAST_YETI_SKUAS = onLook('skua', 'ring', 1.5, 2, 800, 0, 260)

/** Off the frozen wave's crest at 8-10 s, where an iPad had one skua or none (#3243). */
const CREST_SKUAS = onLook('skua', 'ring', 1.5, 2, 700, 0, 130)
/** At 11 s, when those have passed overhead and the ice cave still hides what is past it: a beginner on a sideways phone lost a first chain there (#3334). */
const CREST_LAST_SKUA = onLook('skua', 'ring', 1, 1, 600, 0, 110)

/** On the ridge's left turn at 31.6 s, between two rings an iPad sees neither of (#3120). */
const TURN_SKUAS = onLook('skua', 'ring', 1, 2, 400, 90, 40)
const TURN_SKUA: PacedWave = { ...TURN_SKUAS, count: 1 }
/** Lower: a second later the turn lifts one like those over the top of a desktop's frame (#3407). */
const LOW_TURN_SKUA = onLook('skua', 'ring', 1, 1, 400, 90, -60)
/** Farther out and round the turn, for when those are shot (#3243). */
const NEXT_TURN_SKUAS = onLook('skua', 'ring', 1, 2, 600, 200, 60)

/**
 * One after the other where the helix swings a phone's and an iPad's look off the ring of ten and not yet onto the brutes (#3201, #3226). The first hangs
 * out past the ring's last, so it outlives them, and high over the ice wall that hid it lower down; as a column, or a narrow screen moves it along the ride.
 */
const HELIX_SKUA = onLook('skua', 'column', 1.5, 2, 720, 20, 150)
const NEXT_HELIX_SKUA = onLook('skua', 'ring', 1, 1, 400, 200, 20)

/** On the rider's look, in the seconds a player at four hits a second had shot everything (#3369). */
const spareSkuas = (count: number) => onLook('skua', 'ring', 1.5, count, 800, 0, 150)
/** Higher, for the car pitched up over the ridge's top at 23 s, where a desktop's frame is all sky (#3369). */
const RIDGE_TOP_SKUAS = onLook('skua', 'ring', 1.5, 2, 700, 0, 400)
/** Low over the cave's floor off the rails, all the frame holds under its lintel at 13 s: straight ahead the rails hide them (#3369, #3407). */
const LINTEL_SKUA = skuaFile(1, 330, 40, -95, 1, 1)
/** On the ridge's near slope at 25 s, in front of the crest that hides the rest (#3407). */
const DIP_SNOWMAN: PacedWave = { type: 'snowman', count: 1, formation: 'line', ...over(260, -40, 0, 1) }

/** Left of the rails past the ice cave (#2727), where nothing hides it as the champion comes up at 18 s (#3301). A second comes a second sooner, when a player at four hits a second had shot what is ahead (#3407). */
const CAVE_SKUA = skuaFile(1, 500, -90, 60, 3, 1)

/**
 * Beside and under the rails in the cave's mouth (#3149, #3243): its lintel hides everything higher up until 13.8 s, and one met on the rails
 * there, or frozen on them, fills an upright phone's picture. Well ahead and few (#3301): a beginner leaves them all alive, and nearer they hid the rails.
 */
const CAVE_MOUTH_SKUAS = skuaFile(3, 420, 40, -50, 2, 1)

/** High ahead as the car pitches up over the ridge's top at 23 s (#3201, #3243): the rings below it are behind the rails. */
const DIP_SKUAS = onLook('skua', 'ring', 1.5, 2, 700, 0, 220)

/** Off to the side past the cave, for 15-16 s, clear of the rails (#3243). */
const CAVE_EXIT_SKUA = skuaFile(1, 700, 150, 70, 1, 1)

/** Snowmen by the rails out of the ice cave (#2772), in view as the "Snowmen Incoming!" card goes up at 17 s; its own are not until 19.5 s. */
const CAVE_EXIT_SNOWMEN: PacedWave = { type: 'snowman', count: 3, formation: 'line', ...over(500, 120, 0, 1.2) }

/** Skuas up the valley as the helix swings the rider out into it (#2564), before the Yeti arrives. */
const VALLEY_SKUAS: PacedWave = skuas({ count: 3, ...over(700, -40, 0, 2) })
/** And two where a phone and an iPad look from 38 s, as the helix lets go of the brutes and before those are in sight (#3201, #3243). */
const VALLEY_LOOK_SKUAS = onLook('skua', 'ring', 1, 2, 700, 200, 40)

/** Snowmen down off the last ice cliffs the Yeti brings down (#2512, `biomes/arctic/shelfBreak.ts` `CLINGERS`), while it is aboard. */
const YETI_CLINGERS: PacedWave = { type: 'snowman', count: 4, breakOut: true }

/**
 * Level 4's waves (#937): nine snowmen (eight scouts, which hold the scene's draw calls at 10 s) every ~2 s, standing in lines across the rider's view at three times a line's
 * spacing (#1059). Strung out along the track instead, the far ones of a wave stacked up down the valley in one aim-assist
 * circle (13 at the ice cave's exit, 12 on the ridge).
 */
function snowmen(own: Partial<PacedWave>): PacedWave {
  return { type: 'snowman', count: 9, formation: 'line', formationSpread: 3, weight: 2, ...own }
}

export const level4: LevelConfig = {
  id: 'level4',
  name: 'Antarctica',
  description: 'Snowmen hurl snowmen',
  nightDescription: 'A ribbon falls off the northern lights',
  order: 4,
  biome: 'arctic',
  maxScore: 8 * 15 + 120 * 15 + 36 * 20 + 12 * 35 + 2 * 60 + 400 + 16 * 35 + CHAMPION.score + ENCORE_POINTS, // 3060 (scouts, skuas, snowmen, brutes) + the Yeti's fists and reward (bossSpecs.ts; snowballs and thrown snowmen are bonus kills) = 3580, + tricks = 4140, + the champion = 4260, + the encore's prizes (#2695) = 4380
  message: "You've made it! Congrats!",
  nextLevel: 'level5',
  // The Mammoth in the Glacier (#1383): shoot the ice block on the helix's approach and the mammoth leads the car through the
  // brutes. The shelf break (#1384): at the airtime crest the ice shelf cracks into floes and open water for the rest of the run.
  mechanics: { mammoth: true, shelfBreak: true, encore: true },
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
      skuas({ count: 5, formationSpread: 2.3 }),
      skuas({ count: 7, formationSpread: 2.3, weight: 3.5 }),
      // A second before the drop's files: the Rapid gun has shot the rings by the crest (#2618).
      skuas({ count: 3, formationOrigin: { ahead: 380, side: 0, up: 20, onLook: true }, formationSpread: 1.6, weight: 1 }),
      // In single file down the first drop, and on through the cave's mouth: pitched down the dive, the rider's frame holds nothing farther
      // than ~200 units ahead, so everything off the rails' line leaves the top of it (#937, #2568).
      skuaFile(4, 350, 0, 20, 1.9, 0.05),
      // Beside the rails and under them where the car is still pitched at the floor (#2568): four close together over its crest (#2618), low enough that one left alive passes under a phone's look (#3243).
      skuaFile(4, 430, 40, -15, 0.8, 1.8),
      // A V far out past the cave's mouth, small and off the rails as it comes in sight (#2727, #3243).
      skuas({ count: 3, formation: 'v', ...over(950, -70, 70, 1.5), weight: 1 }),
      // The Thaw (#1382): the cave's snowmen are frozen in its walls and break out onto its floor as the car comes.
      { type: 'snowman', count: 6, breakOut: true, weight: 2.6 },
      { ...CAVE_EXIT_SNOWMEN, weight: 0.05 },
      // In towards the rails, or they bunch with the snowmen (#3201).
      skuas({ count: 3, ...over(600, 140, 120, 1.25), weight: 1.95 }),
      // The blizzard builds from its wave up the ridge for 7 s to its height over the top, holds through the airtime
      // crest and blows out as the shelf breaks under it (#1384, `biomes/arctic/shelfBreak.ts`).
      snowmen({ count: 8, waveLabel: 'Snowmen Incoming!', weather: 'blizzard', weatherPulse: { riseS: 7, holdS: 2, fadeS: 1.5 }, weight: 0.5 }),
      // A ring up on the ridge ahead of the blizzard's snowmen, for the stretches up it that had nothing to shoot (#1145).
      // Four, and five after them: more flew across the champion and took a phone's shots, or froze in front of him (#3149); far enough ahead to stay behind him (#3201), and high, or one a beginner leaves fills the picture at 24 s (#3301).
      skuas({ count: 4, ...over(460, 110, 170, 1) }),
      skuas({ count: 5, weight: 1.5 }),
      skuas({ count: 3 }),
      // Four each: six of the snowmen come with the brutes instead, for them to throw (#1609).
      snowmen({ count: 4, weight: 0.2 }),
      // Straight ahead off the ridge's dip (25-26 s, #2564): it hid everything for over a second, a hair short of a lost chain; to the left, or it bunches with the snowmen (#3201).
      skuas({ count: 2, formationOrigin: { ahead: 300, side: -55, up: 40, onLook: true }, weight: 0.8 }),
      // The skuas after them come two seconds sooner: the snowmen sank before they flew in, 1.4 s with nothing to shoot (#2122, #2564).
      snowmen({ count: 4, weight: 1.2 }),
      // Straight ahead as they fly in, or an upright phone has nothing until the helix turns to them (#2564); wide, or they bunch with the snowmen still up (#2772).
      skuas({ count: 5, formationOrigin: { ahead: 500, side: 0, up: 100, onLook: true }, formationSpread: 1.7, weight: 2.4 }),
      // Fewer in each of these for the three up the valley at 36 s (`VALLEY_SKUAS`).
      skuas({ count: 5, weight: 1.8 }),
      skuas({ count: 6, formationSpread: 2, weight: 2.1 }),
      // The brutes rise ahead of the car round the helix's outer floor, where the Mammoth in the Glacier
      // (#1383), once shot free, leads the car through them (`biomes/arctic/mammoth.ts`).
      snowmen({ type: 'snowmanBrute', count: 12, waveLabel: 'Brutes!', ...over(220, 125, 0, 0.7), weight: 10.5 }),
    ],
    boss: 'yeti',
  }),
  // Throws allies (#1609): snowmen among the brutes, arriving with them, for them to hurl at the car (`bruteThrow.hot.ts`).
  [[33], { type: 'snowman', count: 6, formation: 'line', formationSpread: 3 }], [[10], CAVE_MOUTH_SKUAS], [[6], CREST_SKUAS], [[9], CREST_LAST_SKUA], [[13], CAVE_EXIT_SKUA], [[17], CAVE_SKUA], [[20], DIP_SKUAS], [[29], LOW_TURN_SKUA], [[30], TURN_SKUAS], [[30], NEXT_TURN_SKUAS], [[33], HELIX_SKUA], [[34], NEXT_HELIX_SKUA], [[36], VALLEY_SKUAS], [[36], VALLEY_LOOK_SKUAS], [[38, 40], YETI_LEAD_SKUA], [[41], YETI_SKUAS], [[46, 50], LATE_YETI_SKUA], [[47], YETI_CLINGERS], [[53], LAST_YETI_SKUAS],
  // For four hits a second (#3369), paid for with the rings of 22 to 31 s and four snowmen: the level stands at the cap of 4 enemies a second.
  [[1, 5, 8], spareSkuas(1)], [[16], CAVE_SKUA], [[16], spareSkuas(1)], [[28], TURN_SKUA], [[10], LINTEL_SKUA], [[3, 6, 7, 33], spareSkuas(2)], [[21], RIDGE_TOP_SKUAS], [[28], TURN_SKUA], [[23], DIP_SNOWMAN], [[23], spareSkuas(1)],
  [[41, 42, 44], FAR_YETI_SKUAS]),
  champion: true,
  starThresholds: STAR_SHARES,
  // Big dark snowballs against the snow; Flash Freeze (#1381): its kills stand as ice that stops a shot.
  combat: { bulletColor: '#000000', bulletSize: 40, freeze: true },
  environment: { treeCount: 80 },
}
