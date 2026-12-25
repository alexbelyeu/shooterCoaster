import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** Ash, and embers knocked off the crust. */
export const miss: WorldMiss = { puff: missPuff(['#4a3a36', '#2e2422'], 'spark', ['#ff7a2a', '#c8401a'], { size: 1.2, glow: 1.2 }) }
