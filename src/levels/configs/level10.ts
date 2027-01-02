import type { FormationOrigin, LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, GEODE_SINGS, STAR_SHARES } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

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
/**
 * One bat on the rider's look, or over the rails ahead, for the seconds a player at four hits a second had shot everything
 * (#3369). From the drift on some are `echoing`, in the dark; the rest hang lit and pay no "Echo!", so an average player's score stays.
 */
const loneBat = (ahead: number, side: number, up: number): PacedWave => onLook('bat', 'line', 1, 1, ahead, side, up)
const railBat = (ahead: number, side: number, up: number): PacedWave => ({ type: 'bat', count: 1, formation: 'column', ...over(ahead, side, up, 1) })
const echoing = (wave: PacedWave): PacedWave => ({ ...wave, echo: true })
/** Bats in the Mine Wyrm's fight (#2563, #3248): high, where his head doesn't hide them, on the side the helix turns to, and past his weak points so those stay the nearer shot. */
const overTheWyrm = (count: number, ahead: number, wave: Partial<PacedWave> = {}): PacedWave =>
  batRing(count, 1, { ahead, side: 350, up: 420, onLook: true }, wave)

export const level10: LevelConfig = {
  id: 'level10',
  name: 'Haunted Mine',
  description: 'Pitch dark, but every shot lights up the bats',
  order: 10,
  biome: 'mine',
  // 176 bats (12 of them roosting, each shot asleep for QUIET; 102 in the dark from the drift on with an "Echo!" each, #1410, #1411), 3 skeleton miners and 9 ghost lanterns (3 freed by the miners, `scoring.ts` `FREES`) (4035) + the Mine Wyrm's 4 back crystals and reward (bossSpecs.ts) + The Geode Sings! (#1413) = 4875, + tricks = 5435, + the encore's prizes (#2686) and the champion = 5675
  maxScore: 176 * 15 + 12 * 10 + 102 * 10 + 3 * 25 + 9 * 20 + 4 * 60 + 500 + 16 * 35 + GEODE_SINGS.score + ENCORE_POINTS + CHAMPION.score,
  message: 'You cleared the Haunted Mine!',
  nextLevel: null,
  // Every shot pings in the dark (Echo, #1410); the shift bell lights the cavern's dead lanterns and starts its machines
  // (the Ghost Shift, #1411, `biomes/mine/ghostShift.ts`); the geode's crystal sings when shot on the geode straight (#1413):
  // the cavern echoes and the boss is called. None of them runs in Boss Rush.
  champion: true,
  mechanics: { singingGeode: true, echo: true, ghostShift: true, encore: true },
  // The ride from the brief (#1341, `mineTrack.ts`), shipped in the mine world's chunk: the lamp room, the lift (5 s),
  // the shaft (8 s), the drift's swerves, the cavern low over the lake (21 s), the geode straight (34 s) and the helix
  // round the spire (38 s). Bats in swarms out of the dark, skeleton miners racing the car on the drift's side rail, then the Mine
  // Wyrm (#1337), blind, striking at the rider's echoes round the helix.
  // #1269: weights are seconds (45 over the wave span). A bat takes ~2.5 s to fly into view and the player clears a
  // flock in ~4, so a small flock comes every two seconds to the spire (31 s), lone ones between them for a faster shot (#3369), each spread wide so no two share an aim
  // circle, and four late in the Wyrm's fight at 47 and 56 s (#1345; of seven they took every
  // shot the model player had, and the Wyrm never fell, #2028); more than the player can shoot (#1058). The miners and the ghosts
  // they free leave more alive in the drift, so its flocks fly wider (`challenge` bunching, #1339, #2563). Two roosts (#1610) hang
  // under the drift's sets ahead as the car runs it (9 and 15 s, the second on free sets past the first's, #1636; at 11 and 15 s, before it kept off them, their sleepers bunched three in an aim circle, #1058): shot near, each wakes into a swarm at the car.
  // The ride into the Wyrm (#2290): rings at 34 and 35 s, then a flock its tell drives out of the roof (`COLONY_FLEES`), near enough
  // that the car is past them by its first window, where any left would take the shots meant for its crystals.
  // The plunge's pour is listed first (#2563): a wave's place in the list seeds it, so there it leaves every other flock's seed alone.
  ...withWavesAt(paceLevel({
    waves: [
      { type: 'bat', count: 10, waveLabel: 'Bats!', formation: 'v', formationSpread: 3, weight: 2 },
      { type: 'bat', count: 5, formation: 'ring', formationSpread: 3.5, weight: 2 },
      // Over the lift's crest, close and small (#2324): on the climb the seat looks up past the winding wheel, where an
      // upright phone had nothing to shoot for 1.9 s. At 4 s, not 5, so they are in reach by the slow part (#2906); the row at 3 s fills the climb before.
      { type: 'bat', count: 5, waveLabel: 'Up the Trestle!', formation: 'ring', ...over(300, 0, 190, 1.2) },
      // The plunge (#3052): three over the cavern floor for the crest, four in file up the rails at the shaft's foot (six in file bunch in one aim circle, six in a V leave the foot empty).
      // The file hangs on the rails, not beside them (#3279): a beginner's one shot before the miners comes at 9.1 s.
      { type: 'bat', count: 3, formation: 'ring', ...over(900, 0, 130, 1) },
      { type: 'bat', count: 4, waveLabel: 'Down the Shaft!', formation: 'column', ...over(360, 0, 5, 1), weight: 3 },
      // The skeleton miners (#1339) wait on the side rail beside the drift and race the car along it (9.8-15 s on the
      // ride). Where their carts sit follows the car (`minerRace.hot.ts`), not the wave's time: at 9 s they stand on the
      // rail's start, in the frame all the way down the shaft, so the banner names what the rider sees (#2257; at 10 s
      // it was all but over before they came).
      { type: 'skeletonMiner', count: 3, waveLabel: 'Skeleton Miners!', weight: 2 },
      // Four each in the drift's flocks: its roosts (#1610) and the lone bats (#3369) are the rest.
      { type: 'bat', count: 4, waveLabel: 'Into the Drift!', formation: 'ring', ...over(600, 0, 60, 2), echo: true },
      { type: 'bat', count: 4, formation: 'ring', formationSpread: 3.5, echo: true },
      { type: 'bat', count: 4, formation: 'v', formationSpread: 3, weight: 2, echo: true },
      { type: 'bat', count: 3, formation: 'ring', ...over(450, -100, 70, 2), echo: true },
      // Close and early (#3179): a wave takes 1.5 s to be shootable, and nothing was as the car turned under the crystal vein (18 s).
      // On the look, this and the next two (#3248): the drift turns faster than a tablet's frame keeps what hangs over the rails.
      { type: 'bat', count: 4, formation: 'ring', formationSpread: 2, formationOrigin: { ahead: 700, side: 200, up: 90, onLook: true }, weight: 2, echo: true },
      { type: 'bat', count: 4, waveLabel: 'The Crystal Cavern!', formation: 'spiral', formationSpread: 3, formationOrigin: { ahead: 700, side: 400, up: 120, onLook: true }, weight: 2, echo: true },
      // Small and up off the water (#2469): an upright phone passed by rings wide of the rails or half pressed onto the floor.
      // Off to the side the view swings to, so they come into it one after another up to the bat matriarch (#3200, #3248).
      batRing(4, 3, { ahead: 750, side: 720, up: 200, onLook: true }),
      // The Ghost Shift (#1411): the shift bell rings as the drift opens into the cavern and its cold lanterns catch down
      // the line, every other one freeing a ghost lantern (#1338) as it does (`breakOut`, `biomes/mine/ghostShift.ts`).
      { type: 'ghostLantern', count: 6, waveLabel: "Shift's On!", breakOut: true },
      // Nearer than the rings after it (#2906): from 1300 ahead, a phone had one target from 24 to 26 s.
      batRing(3, 2.2, { ...LAKE_FAR, ahead: 800 }, { waveLabel: 'Over the Lake!', weight: 3 }),
      batRing(2, 2.4, LAKE_FAR, { weight: 2 }),
      batRing(4, 2.2, LAKE_FAR, { weight: 1 }),
      // A second sooner than an even pace: shot fast, the bat matriarch is down by 25 s, and a phone ran dry at 30 s (#3332).
      batRing(6, 2.4, LAKE_NEAR, { waveLabel: 'The Whole Colony!', weight: 3 }),
      // Rings of 8 at most (#1458): a ring's radius is its spread whatever its count, so more on one circle crowd an
      // aim-assist circle.
      batRing(5, 2.4, LAKE_NEAR, { waveLabel: 'The Spire!' }),
      batRing(5, 2.2, GEODE_TURN, { weight: 13 }),
    ],
    boss: 'mineWyrm',
  }), [[1], { type: 'bat', count: 3, formation: 'ring', ...over(700, 0, 90, 2) }],
    [[3], { type: 'bat', count: 4, formation: 'ring', ...over(700, 0, 210, 1) }],
    [[39], overTheWyrm(4, 850, { releasedBy: 'wyrm:plunges' })],
    [[42], overTheWyrm(4, 1000)], [[44], overTheWyrm(4, 800)],
    // The second over his last heart (#3297): from ahead of the car they were hidden behind his head.
    [[47], { type: 'bat', count: 4, formation: 'ring', formationSpread: 6, echo: true }], [[56], overTheWyrm(4, 800)],
    [ROOSTS_AT, { type: 'bat', count: 6, roost: true }],
    [[34], batRing(4, 2.2, GEODE_TURN)],
    // Out of view before his crystals open (#3179, #3248): a nearer bat takes their shots, and he dives with them unbroken.
    [[35], batRing(3, 2, { ...GEODE_TURN, ahead: 800 })],
    // Beyond his crystals, so they are left for the seconds he is out of sight (#3248).
    [[36], batRing(3, 1.5, { ahead: 1850, side: -300, up: 450, onLook: true })],
    [[36], { type: 'bat', count: 3, formation: 'ring', ...over(420, 0, 40, 2), releasedBy: 'wyrm:stirs', echo: true }],
    [[38], overTheWyrm(5, 1350, { releasedBy: 'wyrm:cracks' })],
    // For four hits a second (#3369), paid for from the rings. None near the car from 22 to 24 s but one over the rails: a slow
    // rider's shots at the bat matriarch went to it, and she left. Few at 4 to 6 s: the plunge's bats went by unshot, circled and bunched from 45 s.
    [[1], loneBat(250, 0, 0)], [[10, 20], echoing(loneBat(250, 0, 0))], [[17, 32], echoing(loneBat(700, 200, 90))],
    [[3, 6], loneBat(700, -250, 200)], [[33], echoing(loneBat(700, -250, 200))], [[1], loneBat(700, 0, 150)], [[15, 21], echoing(loneBat(700, 0, 150))],
    [[10, 17, 24, 25, 31], loneBat(1000, 0, 220)], [[9], railBat(240, 0, 28)], [[5, 12, 20, 21, 22, 29, 32], railBat(400, 0, 40)],
    [[9, 15, 19, 21, 24, 25, 26, 29], railBat(700, 0, 90)], [[19], echoing(loneBat(700, 450, 120))], [[22, 29], echoing(loneBat(900, -350, 300))],
    [[10, 16], echoing(loneBat(600, -120, 300))], [[27, 32], railBat(700, -180, 130)], [[14], railBat(500, 120, 90)]),
  starThresholds: STAR_SHARES,
  // The Ghost Shift (#1411): the cavern's dead lanterns and machines start as the car enters it, dark from there to the end.
  environment: {},
}
