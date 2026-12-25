import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** Leaves and mud. */
export const miss: WorldMiss = { puff: missPuff(['#5a4a30'], 'feather', ['#4f8f2e', '#6b4a28'], { size: 2.6 }) }
