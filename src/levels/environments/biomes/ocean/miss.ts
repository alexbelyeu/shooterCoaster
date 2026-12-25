import { missPuff, type WorldMiss } from '@/effects/missPuff'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'

/** Spray off the sea; dry sand on the islands. */
export const miss: WorldMiss = {
  puff: missPuff(['#cdb985'], 'drop', ['#a9a77c']),
  over: { y: () => WATER_Y, puff: missPuff(['#cfeef2'], 'drop', ['#ffffff', '#9fdce4'], { up: 48 }) },
}
