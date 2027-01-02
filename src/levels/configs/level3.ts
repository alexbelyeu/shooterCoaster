import type { LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

/**
 * Level 3's jellyfish (#937): a small line every 2 s, each placed in view where the rider is when it arrives, so one is
 * coming up as the last is shot.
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

/**
 * Along the look from the corkscrew up to the Kraken, not by the rails, which leave an upright phone's frame there; jellies singly, so shots are free for his pads (#3142).
 * And one over the first crest, where that phone sees neither jelly line (#3334).
 */
const JELLY_AHEAD = onLook('jellyfish', 'line', 1.5, 1, 450, 0, 10)
const fishAhead = (count: number): PacedWave => onLook('flyingFish', 'line', 1, count, 450, 0, 0)

/** By the rails through level 3's corkscrew (#2465). */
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

export const level3: LevelConfig = {
  id: 'level3',
  name: 'Ocean',
  description: 'The Kraken wants you',
  nightDescription: 'Something bright swims under the rails',
  order: 3,
  biome: 'ocean',
  // Every jellyfish popped at full charge, four times its 24 (`jellyCharge.ts`): 4598 + the Kraken's 5 sucker pads and
  // reward (bossSpecs.ts) = 6424, + tricks = 6984, + the encore's prizes (#2686) = 7104, + the champion = 7224
  // The shoal's seven fish count (#1614): the true maximum lets the hunter reach them; shooting it first saves the shoal, not score.
  maxScore: 47 * 24 * 4 + 36 * 25 + 26 * 12 + 5 * 60 + 400 + 16 * 35 + ENCORE_POINTS + CHAMPION.score,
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
      // Jelly lines of two or three, each jelly worth 24 (a line pays what a line of four did, `scoreBand.ts`), and fish lines
      // spread 5 (#2171): at 3 hits a second the rider pops a jelly a second, so lines of five dived unshot and a line's
      // far end never came into view (the 21 Dec review: 47 of 107 hit, 46%, the lowest level).
      // The first jelly column comes before the sharks (24 s): an upright phone sees little of a line (#2618).
      // Through the arch and the corkscrew (27-38 s) jellies hang by the rails ahead, the middle of the view whichever way up the car
      // is, and fish and single jellies close it along the look (33-36 s): more jellies
      // left charging then draw the shots the Kraken needs before its eye leaves the view (~52 s).
      // At 4 hits a second the gaps show (#3364): the second column comes at 1 s, as the first is shot, and the sharks come one wave a
      // second (10-16 s), threes in the middle: nothing was up from 16.4 s to 18 s.
      // Fish with the first jellies, out in front of the station: a jelly pops on its third shot or just under a second after its last (#3070), so the ride's first shot would pop nothing at once (#2297).
      { ...jellyColumn(-34), weight: 0.01, waveLabel: 'Into the Deep!' }, { ...flyingFish(4, 1.3), ...over(450, 0, 0, 2) }, { ...jellyColumn(34), weight: 2.69 }, jellyColumn(-34), jellyColumn(34),
      jellyfishLine(2, 7), jellyfishLine(3, 7, -1, 1),
      shoal(4, 1, 1.5, 'Sharks!'), shoal(4, -1), shoal(3), shoal(3, -1, 0.7), shoal(3, 1, 0.8), shoal(3), shoal(4, -1), FISH_SHOAL,
      jellyfishLine(2, 8, 1, 1.5, 'Jellyfish Bloom!'), jellyfishLine(2, 8, 1, 1.5), SURFERS, flyingFish(3, 2),
      jellyfishLine(2, 8, 1, 1), { ...jellyColumn(40, 450, 10, 3, 4), weight: 1 }, shoal(3, 1, 2), { ...ROLL_JELLIES, weight: 1 }, shoal(4),
      { ...jellyColumn(-40, 300, 10, 3, 4), weight: 2.7 }, { ...ROLL_JELLIES, weight: 1.3 }, { ...flyingFish(4, 14.5), ...ROLL_FISH },
    ],
    boss: 'kraken',
    bossAt: 38,
    // A pair over the sea, one in his grip as the car goes under (nothing was in view there till his eye came round, #2514), one under
    // the sea below the rails, where the rider looks from 47 s, and one beside his eye as the car climbs out. The 35 s fish
    // are listed last so the fight's waves keep their seeded slots.
    // From 17 s single jellies by the rails and two fish on the look, out of the bloom's lines: a good player had nothing as the
    // champion fell (20.2 s) and again past the Rogue Wave (22.9 s) (#3364).
  }), [[8, 33, 34, 35], JELLY_AHEAD], [[17, 18, 22], jellyColumn(40, 300, 10, 1, 4)], [[21], fishAhead(2)], [[36], fishAhead(3)], [[41], jellyColumn(50, 400, 10, 2, 4)], [[43], jellyInGrip(2, 0, 10)], [[45], jellyColumn(35, 280, -44, 2, 1)], [[47], jellyInGrip(1, 40, 40)], [[35], fishAhead(3)]),
  champion: true,
  starThresholds: STAR_SHARES,
  environment: { hasWater: true },
  mechanics: {
    /** The Kraken beaten early bursts into pearls and his treasure (#2686). */
    encore: true,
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
}
