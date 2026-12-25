import { missPuff, type WorldMiss } from '@/effects/missPuff'
import { HALL } from './blockout'
import { GYM_SCALE } from './scale'
import { gymSurface } from './surface.hot'

/** Chalk off the mats, and off the hall's four walls: to a bullet, ground with no top. */
export const miss: WorldMiss = {
  puff: missPuff(['#e8e4dc', '#c8c2b8'], 'mote', ['#f4f1ea']),
  ground: (x, z) => (Math.abs(x) > (HALL.w / 2) * GYM_SCALE || Math.abs(z) > (HALL.d / 2) * GYM_SCALE ? Infinity : gymSurface(x, z)),
}
