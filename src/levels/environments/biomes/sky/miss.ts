import { missPuff, type WorldMiss } from '@/effects/missPuff'
import { CLOUD_Y } from './config'

/** Wisps off the cloud sea; turf on the islands. */
export const miss: WorldMiss = {
  puff: missPuff(['#6b5a38'], 'feather', ['#5f9a3c'], { size: 2.4 }),
  over: { y: CLOUD_Y, puff: missPuff(['#ffffff', '#f0dfe0'], 'dust', ['#ffffff'], { up: 12, gravity: -4, size: 5, spin: 1 }) },
}
