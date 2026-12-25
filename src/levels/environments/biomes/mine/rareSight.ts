import { placeSound, sfx } from '@/audio/sfx'
import { gameTime } from '@/core/gameClock'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { plated, type Plate } from '../../shared/paintedParts'
import { GEODE_GLOW } from './mineMaterials'

const LIT = '#ffe02e'
const PALE = '#fffbd6'

/** The canary from behind, head up. */
const PLATES: readonly Plate[] = [
  [LIT, 0, -26, 11, 17, 1.57, 3],
  [LIT, 24, 6, 22, 8, 0.35, 9],
  [LIT, -24, 6, 22, 8, -0.35, 9],
  [PALE, 0, 0, 9, 20, 0, 12],
  [LIT, 0, 20, 8, 8, 0, 12],
  ['#ff8a1f', 0, 30, 4, 5, 1.57, 3],
]

/** When this run's canary sang, in game time (-1: it hasn't); `SingingGeode` lights the crystals from it. */
export const CANARY = { sangAt: -1 }

/** A canary made of light (#2561) flies ahead of the car over the lake; a hit sets it singing and the cavern's crystals blazing. */
export const rareSight: NightSight = {
  label: 'The Canary Sings!',
  seconds: 4.4, // from just after the champion's exit (`championWindow`) to the geode straight
  visits: [{ from: 29.4, at: 32.4, side: 0, up: 65 }],
  radius: 38,
  build: () => plated(PLATES),
  pose(mesh, k) {
    mesh.position.set(40 * Math.sin(7 * k), 18 * Math.sin(16 * k), 118 - 500 * k)
    mesh.rotation.set(-0.5, 0, -0.4 * Math.cos(7 * k))
    mesh.scale.x = 0.7 + 0.3 * Math.cos(60 * k)
  },
  hit(at) {
    CANARY.sangAt = gameTime()
    GEODE_GLOW.uSing.value.set(at.x, at.y, at.z, 0)
    sfx().canarySong(placeSound(at))
  },
  call: (at) => sfx().kill(1, 'flutter', placeSound(at)),
  burst: nightBurst([LIT, PALE], 'flutter', { gravity: -20 }),
}
