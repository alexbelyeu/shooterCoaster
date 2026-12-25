import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** Ash, and embers knocked off the crust. */
export const miss: WorldMiss = { puff: missPuff(['#6b5852', '#3a2e2b'], 'spark', ['#ff7a2a', '#c8401a'], { size: 1.2, glow: 1.2 }) }
