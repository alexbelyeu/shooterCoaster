import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** Powder snow, blue in its shade so it shows on white ground. */
export const miss: WorldMiss = { puff: missPuff(['#ffffff', '#b4cfe6'], 'mote', ['#8fb6d8', '#ffffff']) }
