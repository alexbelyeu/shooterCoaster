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
  // 167 bats (12 of them roosting, each shot asleep for QUIET; 113 in the dark from the drift on with an "Echo!" each, #1410, #1411), 3 skeleton miners and 9 ghost lanterns (3 freed by the miners, `scoring.ts` `FREES`) (4010) + the Mine Wyrm's 4 back crystals and reward (bossSpecs.ts) + The Geode Sings! (#1413) = 4850, + tricks = 5410, + the encore's prizes (#2686) = 5530
  maxScore: 167 * 15 + 12 * 10 + 113 * 10 + 3 * 25 + 9 * 20 + 4 * 60 + 500 + 16 * 35 + GEODE_SINGS.score + ENCORE_POINTS + CHAMPION.score,
  message: 'You cleared the Haunted Mine!',
  nextLevel: null,
  // Every shot pings in the dark (Echo, #1410); the shift bell lights the cavern's dead lanterns and starts its machines
  // (the Ghost Shift, #1411, `biomes/mine/ghostShift.ts`); the geode's crystal sings when shot on the geode straight (#1413):
  // the cavern echoes and the boss is called. None of them runs in Boss Rush.
  champion: true,
  mechanics: { singingGeode: true, echo: true, ghostShift: true, encore: true },
