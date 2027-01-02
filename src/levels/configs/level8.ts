import type { LevelConfig } from '@/types/level'
import { paceLevel } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

/** Level 8's toucan rings, each hung where that second of the ride has open air (`over`, #2562). */
const toucans = (count: number, ...at: Parameters<typeof over>) => ({ type: 'toucan', count, formation: 'ring', ...over(...at) }) as const
/** Level 8's temple spiders in its dark passage (#1238): spread wide down its walls, its lamps out where they cling (#2690). */
const PASSAGE_SPIDERS = { type: 'templeSpider', count: 3, formationSpread: 5 } as const
/** Up beside the rails while the temple's first spiders are still round the bend (#2690). */
const LATE_SNAPJAWS = { type: 'snapjaw', count: 3, within: [300, 900] } as const
/** Four by default on a ring `r` wide, hung on the rider's look: an upright phone has all of it in view, a V's arms not (#3239). */
const diamond = (r: number, ahead: number, side: number, up: number, count = 4) => onLook('toucan', 'ring', r, count, ahead, side, up)
/** `n` in a row across the rider's look, further apart the higher `r`; one alone lands without the row's 0.6 s of stagger. */
const row = (n: number, r: number, ahead: number, side: number, up: number) => onLook('toucan', 'line', r, n, ahead, side, up)
const one = (ahead: number, side: number, up: number) => row(1, 1, ahead, side, up)
/** Over the rails, round the helix and through the Guardian's cloister, whose wall and roof hide all that hangs outside it (#3239): nearer than ~160 they fly in the rider's face, further than ~250 its wall hides them. */
const gallery = (ahead: number, count = 4, spread = 1) => ({ type: 'toucan', count, formation: 'column', ...over(ahead, 0, 28, spread) }) as const
/** One further down the rails, a little higher: in sight later than `gallery(240, 1)`, and longer. */
const farOverRails = { ...gallery(400, 1), ...over(400, 0, 40, 1) }
/** Level 8's fight waves (#1183): high beside the Temple Guardian, wide enough not to bunch as they flee. */
const FIGHT_TOUCANS = { type: 'toucan', count: 4, formation: 'v', ...over(900, -200, 80, 7) } as const
/** Beside the rails as the car passes under the guardian, whose body hides anything in the air behind it (#3019). */
const HELIX_SNAPJAWS = { type: 'snapjaw', count: 4, within: [450, 1100] } as const
/** Nearer, for the second its wall fills the view (#3177). */
const WALL_SNAPJAWS = { type: 'snapjaw', count: 4, within: [600, 1000] } as const
/** Ahead of The Flock: the birds of 2 and 3 s can all be behind the giants by 6 s (#3019). */
const FLOCK_LEAD = diamond(0.6, 280, 0, 30, 2)
/** Down in the drop, by its rails: the rings are over the rider's head while the car dives (#3177). Nearer than the first creeper's knot, which waits for them (`CREEPER_SECONDS`). To the side: a slow rider flies through what he hasn't shot, and over the rails it hid them (#3278). */
const DROP_TOUCANS = onLook('toucan', 'v', 0.4, 3, 200, 150, -380)

export const level8: LevelConfig = {
  id: 'level8',
  name: 'Jungle Ruins',
  description: 'Toucans up top, plants that bite below',
  nightDescription: 'The fireflies have made a moth',
  order: 8,
  biome: 'jungle',
  maxScore: 212 * 15 + 2 * 45 + 4 * 60 + 500 + 7 * 30 + 125 + 16 * 35 + CHAMPION.score + ENCORE_POINTS, // 168 toucans, 22 snapjaws and 22 temple spiders, 3180, + 2 spider clutches burst (45 each, #1612) + the Temple Guardian's chest glyphs, eyes and reward (bossSpecs.ts) = 4010, + the shrine's 7 masks (`SHRINE_MASK`) and the 5 creepers (`OVERGROWTH_BONUS`) = 4345, + tricks = 4905, + the champion = 5025, + the encore's prizes (#2695) = 5145
  message: 'You cleared Jungle Ruins!',
  nextLevel: 'level9',
  champion: true,
  // Overgrowth (#1415): creepers across the rails in the cut and either side of the falls; shoot the knot or the car is snagged.
  // Shut the falls (#1416): shoot the sluice gate's glyph and the car rides behind dry falls into a shrine of masks.
  // The rope bridge (#1417) beside the jump, which its `bridge` wave crosses.
  mechanics: { overgrowth: true, sluice: true, ropeBridge: true, encore: true },
  // The ride kit's storyboard through the valleys (#1009, `jungleTrack.ts`), shipped in the jungle world's chunk.
  // Toucans in rings ahead of the rider (0 s the station, 1, 2 and 3 s the turn onto the lift, 4 (`FLOCK_LEAD`), 5 and 8 s the lift, 11 and 12 s
  // the crest and drop, with `DROP_TOUCANS` down in it, #3177), each where neither the giants' crowns, the fig nor the hills hide it from a desktop or an upright phone at that
  // second (`over`, #2562: a wide ring or spiral puts most of its birds behind them), each arriving as the last is shot down or
  // flies off unscored (`TOUCAN_FLEE`, ~3 s after the rider sees it).
  // The approach in its cut to the temple's west face has two waves of snapjaws (#1179, 16 and 18 s), rearing up
  // beside the track where its walls hide the toucans, near enough (`within`) that those hide few of them; they sink back unscored if not shot (`SNAPJAW_SINK`). Then
  // temple spiders (#1195): two on the west face round the passage's door (20 s, coming into view as the next wave's card
  // goes up), and a wave of two to four every second through the dark passage (#1238, 21–25 s; the last at the door, #1504), on its side
  // walls (`jungle/walls.ts` `passage-l` / `-r`), spread wide along them, every other one across the car (`placeWallSwarm`), with
  // one more at 20 and 22 s; none later, for from 23 s they all come down by the east door, in one aim-assist circle (#2690).
  // Each puts out the lamps it is over (`jungle/lamps.hot.ts`). Toucans again out of the east door: a ring waiting past it, framed in the doorway from
  // 25.4 s (#2328; to last to 28 s: a Night Ride has no shrine masks there, #2476), and a V behind the curtain (26 s), a pack of five temple spiders crossing the
  // rope bridge over the ravine (27 s, #1417, unlabelled: the curtain hides it then; shoot its two anchor ropes and it swings down into the gorge with them,
  // `jungle/ropeBridge.ts`), toucans over the jump (28 s), on the helix
  // (31 s) and into the boss's tell (33 s, on the rider's look: the giants and the cloister hide a V there). Between them, for the seconds an upright phone
  // or an iPad had nothing (#3239, #3266): five over the rails in the cut (15 to 17 s), two out of the door (25 s), one before the bridge (27 s), two far off past it (29 s, further than its
  // ropes: nearer birds draw the fire off them), two as the car comes off it (32 s) and two for the turn before the cloister (33 s). Nothing nearer than the champion
  // (29 to 34 s, ~100 off) may be in view before he falls: a bird in front takes the hits that beat him, so the one of 27 s is near enough to be passed by then (#3348). Then columns over the rails round the helix and through the cloister
  // (`gallery`, 34 to 36 s) with snapjaws beside them (35 and 36 s, `HELIX_SNAPJAWS` and `WALL_SNAPJAWS`), and birds along the look's sweep past it, each in view for
  // a second or less (37 to 39 s). On a desktop the 38 s row is nearer than his chest glyphs and takes the first ~1 s of hits off them, which times the fight:
  // two birds more there lose the rider a window, 2 s; two fewer beat him 2 s early. At most 4 a second may come before 34 s, so the extras before it, a lone bird a second for a player at four hits a second among them (#3369), came off the flocks, the packs and the passage.
  // In his fight (#1183) two either side of his head (40 and 41 s) for when one glyph is left, `FIGHT_TOUCANS` for when they are shut, and from 45 s one far off either side,
  // in sight past him until his heart breaks: a second target that takes no hit, all an iPad has there. The 47 s two cover the wait after the first eyes (#2476).
  // His own spiders take over from his last eye (`TempleGuardian.tsx`).
  // The Flock's two point toucans carry spider clutches (#1612, `toucanCarry.ts`): flown across the lift and dropped on the
  // rails ahead, each hatches three temple spiders unless it is shot in the air.
  ...withWavesAt(paceLevel({
    waves: [
      // Half the first flock near, in the sky either side of the wave's sign: the trees hide most of a V from the platform (#2297).
      { type: 'toucan', count: 6, waveLabel: 'Toucans!', formation: 'line', ...over(500, -150, 250, 1.8), weight: 0.01 },
      { type: 'toucan', count: 6, formation: 'v', formationSpread: 2.5, weight: 1.99 },
      { ...toucans(5, 800, -450, -20, 1.3), waveLabel: 'Over the Canopy!' },
      { ...toucans(6, 300, 0, 0, 1.1), weight: 2 },
      { ...toucans(5, 900, 150, 0, 1.5), waveLabel: 'The Flock!', weight: 3, carriers: 2 },
      { ...toucans(5, 900, 300, 200, 1.2), weight: 3 },
      { ...toucans(5, 900, 0, 350, 2), waveLabel: 'Temple Run!' },
      { ...toucans(5, 900, 150, 200, 3), weight: 4 },
      { type: 'snapjaw', count: 3, waveLabel: 'Snapjaws!', within: [200, 900], weight: 2 },
      { type: 'snapjaw', count: 4, waveLabel: 'In the Undergrowth!', within: [400, 1200], weight: 2 },
      // Unlabelled: they come into view as the next wave's card goes up (#2690).
      { type: 'templeSpider', count: 2, formationSpread: 3 },
      { ...PASSAGE_SPIDERS, count: 2, waveLabel: 'Temple Spiders!' },
      { ...PASSAGE_SPIDERS, waveLabel: 'In the Dark!' },
      PASSAGE_SPIDERS,
      // Out at 24 s for the door at 26 s (#2328): nothing can be hit until its fly-in ends, and the doorway shows them from 25.4 s.
      { ...toucans(5, 420, -120, 5, 0.5), waveLabel: 'Down the Falls!', weight: 0.01 },
      { ...PASSAGE_SPIDERS, count: 2 }, // furthest down the passage: three made one bunch with the wave before (#2690)
      PASSAGE_SPIDERS,
      { type: 'toucan', count: 5, formation: 'v', ...over(900, 0, 100, 3) },
      { type: 'templeSpider', count: 5, bridge: true },
      { ...toucans(6, 700, 0, 350, 1.6), waveLabel: 'The Whole Jungle!', weight: 3 },
      { ...toucans(2, 900, -150, 250, 1.2), weight: 2 },
      { ...row(3, 1, 220, 50, 30), weight: 12 },
    ],
    boss: 'templeGuardian',
  }), [[19], LATE_SNAPJAWS], [[20, 22], { ...PASSAGE_SPIDERS, count: 1 }],
    [[1], diamond(0.6, 400, 80, 70)], [[8], diamond(0.6, 220, 0, 40, 3)], [[25], gallery(200, 2, 2)],
    [[32], row(2, 1, 250, 50, 60)],
    [[34], gallery(240, 3)], [[34], one(450, 400, 85)], [[35], gallery(170, 2)], [[35], one(520, 240, 80)], [[35], gallery(240, 1)], [[36], gallery(240, 3, 1.8)], [[36], gallery(160, 1)],
    [[37], one(600, 130, 50)], [[37], one(600, 270, 50)], [[37], one(300, 390, 185)], [[37], one(300, 530, 185)], [[37], one(90, 610, 165)], [[38], row(4, 1.5, 315, 685, 260)],
    [[39], one(990, 530, 280)], [[39], one(990, 720, 300)],
    [[40], row(2, -1.6, 1090, -75, 290)], [[41], row(2, 1.1, 1000, 330, 290)], [[42, 53], FIGHT_TOUCANS], [[45], one(1300, -500, 200)], [[45], one(1300, 500, 200)], [[47], { ...FIGHT_TOUCANS, count: 3 }],
    [[4], FLOCK_LEAD], [[12], DROP_TOUCANS], [[35, 36], HELIX_SNAPJAWS], [[36], WALL_SNAPJAWS],
    // #3266, last in the list: enemies are dealt from one random stream in its order, so a wave put in higher up moves every bird after it.
    [[16, 17], gallery(240, 2)], [[15], gallery(240, 1)], [[29], row(2, 1, 900, -200, 180)], [[27], gallery(180, 1)], [[33], one(240, 240, 70)], [[33], one(150, -200, 180)],
    // For four hits a second (#3369), one bird each: on the look, or over the rails where the giants, the cut or the cloister hide the sky.
    [[13, 20, 31], one(250, 0, 0)], [[5, 7, 9, 10, 12, 14], one(700, 200, 0)], [[10], one(700, -200, 150)], [[30], one(700, 0, 150)],
    [[2, 3, 4, 14, 15, 20, 22, 23, 27, 30, 31, 32, 33], gallery(240, 1)], [[9, 13, 16, 19, 21, 24, 31, 32], farOverRails], [[3, 4, 10, 31], one(250, 80, 60)],
    [[2], one(500, 200, 30)], [[2], gallery(170, 1)]),
  starThresholds: STAR_SHARES,
  // Fewer far trees than before #1193, #1418, #2771 and #3019: the triangles went to the undergrowth, the giants by the rails, the Bloom's nave and The Flock's lead.
  environment: { treeCount: 260 },
}
