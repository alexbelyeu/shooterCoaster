import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** The wet street: thin grey spray. */
export const miss: WorldMiss = { puff: missPuff(['#8c96b0'], 'drop', ['#b4c8e0', '#8494b4'], { up: 44 }) }
