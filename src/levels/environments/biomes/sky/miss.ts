import { missPuff, type WorldMiss } from '@/effects/missPuff'
import { inHole } from './cloudParting'
import { CLOUD_HOLE } from './cloudSea'
import { CLOUD_Y } from './config'
import { skyFloor } from './skyLayout'

/** Wisps off the cloud sea, nothing through the hole torn in it; turf on the islands. */
export const miss: WorldMiss = {
  puff: missPuff(['#6b5a38'], 'feather', ['#5f9a3c'], { size: 2.4 }),
  over: { y: () => CLOUD_Y, puff: missPuff(['#ffffff', '#f0dfe0'], 'dust', ['#ffffff'], { up: 12, gravity: -4, size: 5, spin: 1 }) },
  open: (x, z) => inHole(CLOUD_HOLE.value, x, z) && skyFloor(x, z) <= CLOUD_Y,
}
