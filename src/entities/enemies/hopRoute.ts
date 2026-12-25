/** A lanternfly's route round its wall, its clock and first pose; the hops' figures are in `hopGlideMotion.ts`. */
import { createRng } from '@/utils/rng'
import { HOP, type HopPose, type HopRoute } from './hopGlideMotion'

/** Its route clock `moved` game seconds on; a startled one hurries through its sit (`HOP.startleRate`). */
export const hopClock = (t: number, moved: number, startled: boolean) => t + moved * (startled ? HOP.startleRate : 1)

export const newHopPose = (): HopPose => ({ u: 0, v: 0, off: HOP.standoff, heading: 0, wings: 0, phase: 'sit' })

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export function hopRoute(start: { u: number; v: number }, wall: { width: number; height: number }, seed: number): HopRoute {
  const rng = createRng(seed)
  const mu = Math.min(HOP.margin, wall.width / 2)
  const mv = Math.min(HOP.margin, wall.height / 2)
  const cu = (u: number) => clamp(u, mu, wall.width - mu)
  const cvl = (v: number) => clamp(v, mv, wall.height - mv)
  const route: HopRoute = { u: [cu(start.u)], v: [cvl(start.v)], cu: [], cv: [], sit: [], hop: [], loop: 0 }
  for (let k = 0; k < HOP.hops; k++) {
    const crawl = (rng() * 2 - 1) * HOP.crawlSpread
    const fromU = cu(route.u[k] - Math.sin(crawl) * HOP.crawl)
    const fromV = cvl(route.v[k] + Math.cos(crawl) * HOP.crawl)
    route.cu.push(fromU)
    route.cv.push(fromV)
    route.sit.push((k === 0 ? HOP.sitMin : HOP.sitMin * 0.6) + rng() * HOP.sitSpan)
    let toU: number
    let toV: number
    if (k === HOP.hops - 1) {
      toU = route.u[0]
      toV = route.v[0]
    } else {
      // The longest of a few tries: a hop into a corner is cut short by the margins.
      let best = -1
      toU = fromU
      toV = fromV
      for (let i = 0; i < 4 && best < HOP.distMin; i++) {
        const angle = rng() * Math.PI * 2
        const dist = HOP.distMin + rng() * HOP.distSpan
        const u = cu(fromU + Math.cos(angle) * dist)
        const v = cvl(fromV + Math.sin(angle) * dist)
        const d = Math.hypot(u - fromU, v - fromV)
        if (d > best) {
          best = d
          toU = u
          toV = v
        }
      }
      route.u.push(toU)
      route.v.push(toV)
    }
    route.hop.push(HOP.hopBase + Math.hypot(toU - fromU, toV - fromV) / HOP.hopSpeed)
  }
  route.loop = route.sit.reduce((a, b) => a + b, 0) + route.hop.reduce((a, b) => a + b, 0)
  return route
}
