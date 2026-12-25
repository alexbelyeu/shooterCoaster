import { missPuff, type WorldMiss } from '@/effects/missPuff'
import { LAVA_TOP } from './overflow'

/** Ash, and embers knocked off the crust; pale smoke and molten drops off the risen lava. */
export const miss: WorldMiss = {
  puff: missPuff(['#6b5852', '#3a2e2b'], 'spark', ['#ff7a2a', '#c8401a'], { size: 1.2, glow: 1.2 }),
  over: { y: () => LAVA_TOP.value, puff: missPuff(['#a8988c', '#7d6a60'], 'drop', ['#ffd27a', '#ff7a2a'], { up: 44, size: 2.2, glow: 1.2 }) },
}
