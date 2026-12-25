import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** Turf: blades of grass and a little soil. */
export const miss: WorldMiss = { puff: missPuff(['#6b5a38'], 'feather', ['#4a8a2a', '#6fa83a'], { size: 2.4 }) }
