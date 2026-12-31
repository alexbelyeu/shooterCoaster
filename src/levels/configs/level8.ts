import type { LevelConfig } from '@/types/level'
import { paceLevel } from '../pacing'
import { CHAMPION, ENCORE_POINTS, STAR_SHARES } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

/** Level 8's toucan rings, each hung where that second of the ride has open air (`over`, #2562). */
const toucans = (count: number, ...at: Parameters<typeof over>) => ({ type: 'toucan', count, formation: 'ring', ...over(...at) }) as const
/** Level 8's temple spiders in its dark passage (#1238): spread wide down its walls, its lamps out where they cling (#2690). */
const PASSAGE_SPIDERS = { type: 'templeSpider', count: 3, formationSpread: 5 } as const
/** Up beside the rails while the temple's first spiders are still round the bend (#2690). */
const LATE_SNAPJAWS = { type: 'snapjaw', count: 4, within: [300, 900] } as const
/** Level 8's fight waves (#1183): small Vs high either side of the Temple Guardian, wide enough not to bunch as they flee. */
const FIGHT_TOUCANS = { type: 'toucan', count: 4, formation: 'v', formationSpread: 7 } as const
const FIGHT_LEFT = { ...FIGHT_TOUCANS, formationOrigin: { ahead: 900, side: -200, up: 80 } } as const
const FIGHT_RIGHT = { ...FIGHT_TOUCANS, formationOrigin: { ahead: 900, side: 350, up: 80 } } as const
/** Level 8's run-up to it (#2289): Vs left of the rails, where the helix looks. */
const HELIX_TOUCANS = { ...FIGHT_TOUCANS, ...over(600, -200, 100, 2) } as const
/** The first of them near, on the rider's look as it swings round the helix (#3049): each second's four are in an upright phone's view as the last second's leave it. */
const HELIX_LEAD = onLook('toucan', 'v', 2, 4, 260, -120, 60)
/** Nearer, clear of the giants on an iPad's shape too (#3177). */
const NEAR_LEAD = onLook('toucan', 'v', 1.2, 4, 180, -100, 50)
/** Nearer and dead ahead, before the giants that wall the helix's left (#3049). */
const NEAR_TOUCANS = onLook('toucan', 'v', 1.2, 4, 180, 0, 45)
/** Where the rider's look comes round to as it leaves the temple's wall, sky behind them (#3177). */
const PAST_WALL_TOUCANS = onLook('toucan', 'v', 2, 4, 400, 60, 50)
/** And as it comes round to him, his tell up. */
const TELL_TOUCANS = onLook('toucan', 'v', 2, 4, 350, -60, 50)
/** Beside the rails as the car passes under the guardian, whose body hides anything in the air behind it (#3019). */
const HELIX_SNAPJAWS = { type: 'snapjaw', count: 4, within: [450, 1100] } as const
/** Nearer, for the second its wall fills the view (#3177). */
const WALL_SNAPJAWS = { type: 'snapjaw', count: 4, within: [600, 1000] } as const
/** Ahead of The Flock: the birds of 2 and 3 s can all be behind the giants by 6 s (#3019). */
const FLOCK_LEAD = onLook('toucan', 'v', 2, 4, 450, 0, 60)
/** Down in the drop, by its rails: the rings are over the rider's head while the car dives (#3177). Nearer than the first creeper's knot, which waits for them (`CREEPER_SECONDS`). */
const DROP_TOUCANS = onLook('toucan', 'v', 0.4, 4, 200, 0, -380)

export const level8: LevelConfig = {
  id: 'level8',
  name: 'Jungle Ruins',
  description: 'Toucans up top, plants that bite below',
  nightDescription: 'The fireflies have made a moth',
  order: 8,
  biome: 'jungle',
  maxScore: 212 * 15 + 2 * 45 + 4 * 60 + 500 + 7 * 30 + 125 + 16 * 35 + CHAMPION.score + ENCORE_POINTS, // 160 toucans, 26 snapjaws and 26 temple spiders, 3180, + 2 spider clutches burst (45 each, #1612) + the Temple Guardian's chest glyphs, eyes and reward (bossSpecs.ts) = 4010, + the shrine's 7 masks (`SHRINE_MASK`) and the 5 creepers (`OVERGROWTH_BONUS`) = 4345, + tricks = 4905, + the champion = 5025, + the encore's prizes (#2695) = 5145
  message: 'You cleared Jungle Ruins!',
  nextLevel: 'level9',
  champion: true,
  // Overgrowth (#1415): creepers across the rails in the cut and the east valley; shoot the knot or the car is snagged.
  // Shut the falls (#1416): shoot the sluice gate's glyph and the car rides behind dry falls into a shrine of masks.
  // The rope bridge (#1417) beside the jump, which its `bridge` wave crosses.
  mechanics: { overgrowth: true, sluice: true, ropeBridge: true, encore: true },
  // The ride kit's storyboard through the valleys (#1009, `jungleTrack.ts`), shipped in the jungle world's chunk.
  // Toucans in rings ahead of the rider (0 s the station, 2 and 3 s the turn onto the lift, 4 (`FLOCK_LEAD`), 5 and 8 s the lift, 11 and 12 s
  // the crest and drop, with `DROP_TOUCANS` down in it, #3177), each where neither the giants' crowns, the fig nor the hills hide it from a desktop or an upright phone at that
  // second (`over`, #2562: a wide ring or spiral puts most of its birds behind them), each arriving as the last is shot down or
  // flies off unscored (`TOUCAN_FLEE`, ~3 s after the rider sees it).
  // The approach in its cut to the temple's west face has two waves of snapjaws (#1179, 16 and 18 s), rearing up
  // beside the track where its walls hide the toucans, near enough (`within`) that those hide few of them; they sink back unscored if not shot (`SNAPJAW_SINK`). Then
  // temple spiders (#1195): three on the west face round the passage's door (20 s, coming into view as the next wave's card
  // goes up), and a wave of two to four every second through the dark passage (#1238, 21–25 s; the last at the door, #1504), on its side
  // walls (`jungle/walls.ts` `passage-l` / `-r`), spread wide along them, every other one across the car (`placeWallSwarm`), with
  // one more at 20 and 22 s; none later, for from 23 s they all come down by the east door, in one aim-assist circle (#2690).
  // Each puts out the lamps it is over (`jungle/lamps.hot.ts`). Toucans again out of the east door: a ring waiting past it, framed in the doorway from
  // 25.4 s (#2328; eight, to last to 28 s: a Night Ride has no shrine masks there, #2476), and a V behind the curtain (26 s), a pack of six temple spiders crossing the
  // rope bridge over the ravine (27 s, #1417, unlabelled: the curtain hides it then; shoot its two anchor ropes and it swings down into the gorge with them,
  // `jungle/ropeBridge.ts`), toucans over the jump (28 s), on the helix
  // (31 s) and into the boss's tell (33 s), small Vs over the rails round the helix up to its first window
  // (`HELIX_LEAD` at 34 s, `NEAR_LEAD` and `NEAR_TOUCANS` to 36 s, #3049, `PAST_WALL_TOUCANS` and `TELL_TOUCANS`, #3177, and `HELIX_TOUCANS` at 39 s, #2289; snapjaws by the rails at 35 and 36 s, `HELIX_SNAPJAWS` and `WALL_SNAPJAWS`), then a few through the guardian's fight (`FIGHT_LEFT` / `FIGHT_RIGHT`, #1183; the left near enough the middle that an upright phone sees it, #2421),
  // for when its glyphs are shut: more take the rider's hits off it. 41 and 42 s fly past his shoulders on
  // an upright phone (#2728); the left's 45 and 47 s cover a chest broken early and the wait after the first eyes (#2476). His own spiders take over from his last eye (`TempleGuardian.tsx`).
  // The Flock's two point toucans carry spider clutches (#1612, `toucanCarry.ts`): flown across the lift and dropped on the
  // rails ahead, each hatches three temple spiders unless it is shot in the air.
  ...withWavesAt(paceLevel({
    waves: [
      // Half the first flock near, in the sky either side of the wave's sign: the trees hide most of a V from the platform (#2297).
      { type: 'toucan', count: 6, waveLabel: 'Toucans!', formation: 'line', ...over(500, -150, 250, 1.8), weight: 0.01 },
      { type: 'toucan', count: 6, formation: 'v', formationSpread: 2.5, weight: 1.99 },
      { ...toucans(8, 800, -450, -20, 1.3), waveLabel: 'Over the Canopy!' },
      { ...toucans(8, 300, 0, 0, 1.1), weight: 2 },
      { ...toucans(10, 900, 150, 0, 1.5), waveLabel: 'The Flock!', weight: 3, carriers: 2 },
      { ...toucans(7, 900, 300, 200, 1.2), weight: 3 },
      { ...toucans(9, 900, 0, 350, 2), waveLabel: 'Temple Run!' },
      { ...toucans(9, 900, 150, 200, 3), weight: 4 },
      { type: 'snapjaw', count: 5, waveLabel: 'Snapjaws!', within: [200, 900], weight: 2 },
      { type: 'snapjaw', count: 5, waveLabel: 'In the Undergrowth!', within: [400, 1200], weight: 2 },
      // Unlabelled: they come into view as the next wave's card goes up (#2690).
      { type: 'templeSpider', count: 3, formationSpread: 3 },
      { ...PASSAGE_SPIDERS, waveLabel: 'Temple Spiders!' },
      { ...PASSAGE_SPIDERS, waveLabel: 'In the Dark!' },
      PASSAGE_SPIDERS,
      // Out at 24 s for the door at 26 s (#2328): nothing can be hit until its fly-in ends, and the doorway shows them from 25.4 s.
      { ...toucans(8, 420, -120, 5, 0.5), waveLabel: 'Down the Falls!', weight: 0.01 },
      { ...PASSAGE_SPIDERS, count: 2 }, // furthest down the passage: three made one bunch with the wave before, so the next has four (#2690)
      { ...PASSAGE_SPIDERS, count: 4 },
      { type: 'toucan', count: 7, formation: 'v', ...over(900, 0, 100, 3) },
      { type: 'templeSpider', count: 6, bridge: true },
      { ...toucans(9, 700, 0, 350, 1.6), waveLabel: 'The Whole Jungle!', weight: 3 },
      { ...toucans(10, 900, -150, 250, 1.2), weight: 2 },
      { type: 'toucan', count: 7, formation: 'v', ...over(500, -300, 150, 1.6), weight: 12 },
    ],
    boss: 'templeGuardian',
  }), [[19], LATE_SNAPJAWS], [[20, 22], { ...PASSAGE_SPIDERS, count: 1 }], [[34], HELIX_LEAD], [[35], NEAR_LEAD], [[36], NEAR_TOUCANS], [[37], PAST_WALL_TOUCANS], [[38], TELL_TOUCANS], [[39], HELIX_TOUCANS], [[41, 50], FIGHT_RIGHT], [[42, 45, 47, 53], FIGHT_LEFT], [[4], FLOCK_LEAD], [[12], DROP_TOUCANS], [[35, 36], HELIX_SNAPJAWS], [[36], WALL_SNAPJAWS]),
  starThresholds: STAR_SHARES,
  // Fewer far trees than before #1193, #1418, #2771 and #3019: the triangles went to the undergrowth, the giants by the rails, the Bloom's nave and The Flock's lead.
  environment: { treeCount: 260 },
}
