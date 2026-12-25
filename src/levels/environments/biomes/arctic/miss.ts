import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** Powder snow, blue in its shade so it shows on white ground. */
export const miss: WorldMiss = { puff: missPuff(['#ffffff', '#dcebf8'], 'mote', ['#7fa8d0', '#ffffff']) }
