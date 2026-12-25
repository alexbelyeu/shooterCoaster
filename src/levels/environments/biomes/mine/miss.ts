import { missPuff, type WorldMiss } from '@/effects/missPuff'
import { LAKE_SURFACE } from './config'

/** Rock chips; drips off the lake. */
export const miss: WorldMiss = {
  puff: missPuff(['#6a5c64'], 'confetti', ['#93838c', '#4a3f46'], { size: 2.2 }),
  over: { y: () => LAKE_SURFACE.y, puff: missPuff(['#7fa0b0'], 'drop', ['#a8ccd8']) },
}
