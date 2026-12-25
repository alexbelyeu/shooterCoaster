import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** The wet street: thin grey spray. */
export const miss: WorldMiss = { puff: missPuff(['#5c6478'], 'drop', ['#9fb4cc', '#6f7f9a'], { up: 44 }) }
