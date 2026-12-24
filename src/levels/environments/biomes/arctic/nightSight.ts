import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, paintedPolygon } from '../../shared/paintedParts'

/** One band of the streamer, wound three half turns down its fall: `from` up the winding, `tall`. */
const band = (from: number, tall: number, color: string) =>
  paintedPolygon(
    Array.from({ length: 24 }, (_, i) => {
      const [ax, az, bx, bz] = [i, i + 1].flatMap((n) => [26 * Math.cos(n * 0.4), 26 * Math.sin(n * 0.4)])
      const a = i * 6 - 80 + from
      const b = a + 6
      return [ax, a, az, bx, b, bz, bx, b + tall, bz, ax, a, az, bx, b + tall, bz, ax, a + tall, az]
    }).flat(),
    color,
  )

/** A ribbon of the aurora come loose (#2520): it winds down out of the sky, and a hit cuts it into falling light. */
export const nightSight: NightSight = {
  label: 'Ribbon Cut!',
  seconds: 3,
  visits: [
    { from: 5.6, at: 10, side: 0, up: 50 },
    { from: 26, at: 30, side: 0, up: 50 },
  ],
  radius: 45,
  build: () => mergePainted([band(0, 12, '#ff5fc8'), band(12, 12, '#b48cff')]),
  pose(mesh, k) {
    mesh.position.set(20 * Math.sin(5 * k), 90 - 130 * k, 0)
    mesh.rotation.y = 9 * k
  },
  call: (at) => sfx().kill(1, 'flutter', placeSound(at)),
  burst: nightBurst(['#ff5fc8', '#b48cff', '#6dffb0'], 'shatter', { shape: 'confetti', gravity: 12 }),
}
