import { missPuff, type WorldMiss } from '@/effects/missPuff'
import { levelTime } from '@/store/useGameStore'
import { seaLevel } from './shelfBreak.hot'

/** Powder snow, blue in its shade so it shows on white ground; spray off the sea once the shelf breaks. */
export const miss: WorldMiss = {
  puff: missPuff(['#ffffff', '#dcebf8'], 'mote', ['#7fa8d0', '#ffffff']),
  over: { y: (x, z) => seaLevel(x, z, levelTime()), puff: missPuff(['#dcebf8'], 'drop', ['#ffffff', '#8fb8d4'], { up: 44 }) },
}
