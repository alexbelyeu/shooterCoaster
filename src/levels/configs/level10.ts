import type { FormationOrigin, LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { CHAMPION, ENCORE_POINTS, GEODE_SINGS, STAR_SHARES } from '../scoring'
import { over, withWavesAt } from './shared'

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

export const level10: LevelConfig = {
  id: 'level10',
  name: 'Haunted Mine',
  description: 'Pitch dark, but every shot lights up the bats',
  order: 10,
  biome: 'mine',
  // 167 bats (12 of them roosting, each shot asleep for QUIET; 110 in the dark from the drift on with an "Echo!" each, #1410, #1411), 3 skeleton miners and 9 ghost lanterns (3 freed by the miners, `scoring.ts` `FREES`) (3980) + the Mine Wyrm's 4 back crystals and reward (bossSpecs.ts) + The Geode Sings! (#1413) = 4820, + tricks = 5380, + the encore's prizes (#2686) = 5500
  maxScore: 167 * 15 + 12 * 10 + 110 * 10 + 3 * 25 + 9 * 20 + 4 * 60 + 500 + 16 * 35 + GEODE_SINGS.score + ENCORE_POINTS + CHAMPION.score,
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
      // Over the lift's crest, close and small (#2324): on the climb the seat looks up past the winding wheel, where an
      // upright phone had nothing to shoot for 1.9 s. At 4 s, not 5, so they are in reach by the slow part (#2906); the row at 3 s fills the climb before.
      { type: 'bat', count: 8, waveLabel: 'Up the Trestle!', formation: 'ring', ...over(300, 0, 190, 1.2) },
      // The plunge (#3052): four over the cavern floor for the crest, four in file up the rails at the shaft's foot (six in file bunch in one aim circle, six in a V leave the foot empty).
      { type: 'bat', count: 4, formation: 'ring', ...over(900, 0, 130, 1) },
      { type: 'bat', count: 4, waveLabel: 'Down the Shaft!', formation: 'column', ...over(430, 28, 25, 0.75), weight: 3 },
      // The skeleton miners (#1339) wait on the side rail beside the drift and race the car along it (9.8-15 s on the
      // ride). Where their carts sit follows the car (`minerRace.hot.ts`), not the wave's time: at 9 s they stand on the
      // rail's start, in the frame all the way down the shaft, so the banner names what the rider sees (#2257; at 10 s
      // it was all but over before they came).
      { type: 'skeletonMiner', count: 3, waveLabel: 'Skeleton Miners!', weight: 2 },
      // Six, not eight, in the drift's two flocks (#1610): its roosts are the rest.
      { type: 'bat', count: 6, waveLabel: 'Into the Drift!', formation: 'ring', ...over(600, 0, 60, 2), echo: true },
      { type: 'bat', count: 6, formation: 'ring', formationSpread: 3.5, echo: true },
      { type: 'bat', count: 8, formation: 'v', formationSpread: 3, weight: 2, echo: true },
      { type: 'bat', count: 5, formation: 'ring', formationSpread: 5, echo: true },
      // Close and early (#3179): a wave takes 1.5 s to be shootable, and nothing was as the car turned under the crystal vein (18 s).
      { type: 'bat', count: 7, formation: 'ring', ...over(500, 0, 70, 2.4), weight: 2, echo: true },
      { type: 'bat', count: 8, waveLabel: 'The Crystal Cavern!', formation: 'spiral', formationSpread: 5.2, weight: 2, echo: true },
      // Small and up off the water (#2469): an upright phone passed by rings wide of the rails or half pressed onto the floor.
      // Six, and the ring after the ghosts early and near (#3200): a phone had nothing to shoot for a second before the bat matriarch.
      batRing(6, 2.2, LAKE_FAR),
      // The Ghost Shift (#1411): the shift bell rings as the drift opens into the cavern and its cold lanterns catch down
      // the line, every other one freeing a ghost lantern (#1338) as it does (`breakOut`, `biomes/mine/ghostShift.ts`).
      { type: 'ghostLantern', count: 6, waveLabel: "Shift's On!", breakOut: true },
      // Nearer than the rings after it (#2906): from 1300 ahead, a phone had one target from 24 to 26 s.
      batRing(5, 2.2, { ...LAKE_FAR, ahead: 800 }, { waveLabel: 'Over the Lake!', weight: 3 }),
      batRing(4, 2.4, LAKE_FAR, { weight: 2 }),
      batRing(4, 2.2, LAKE_FAR, { weight: 2 }),
      batRing(8, 2.4, LAKE_NEAR, { waveLabel: 'The Whole Colony!', weight: 2 }),
      // Rings of 8 at most (#1458): a ring's radius is its spread whatever its count, so more on one circle crowd an
      // aim-assist circle.
      batRing(7, 2.4, LAKE_NEAR, { waveLabel: 'The Spire!' }),
      batRing(5, 2.2, GEODE_TURN, { weight: 13 }),
    ],
    boss: 'mineWyrm',
  }), [[1], { type: 'bat', count: 5, formation: 'ring', ...over(700, 0, 90, 2) }],
    [[3], { type: 'bat', count: 6, formation: 'ring', ...over(700, 0, 210, 1) }],
    [[39], roostPour('wyrm:plunges', 4, 700)],
    [[47, 53], { type: 'bat', count: 4, formation: 'ring', formationSpread: 6, echo: true }], [ROOSTS_AT, { type: 'bat', count: 6, roost: true }],
    [[34], batRing(5, 2.2, GEODE_TURN)],
    // Further on than the one before, so some are left until the tell's flock is in reach (#3179); past 800 they take the Wyrm's shots.
    [[35], batRing(4, 2, { ...GEODE_TURN, ahead: 800 })],
    [[36], { type: 'bat', count: 5, formation: 'ring', ...over(420, 0, 40, 2), releasedBy: 'wyrm:stirs', echo: true }],
    [[38], roostPour('wyrm:cracks', 5, 1100)]),
  starThresholds: STAR_SHARES,
  // The Ghost Shift (#1411): the cavern's dead lanterns and machines start as the car enters it, dark from there to the end.
  environment: {},
}
