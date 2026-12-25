/** The temple spider's drop and looping dash-and-pause route on a wall (#1195), in `hopGlideMotion.ts`'s wall coordinates; the per-frame pose is in `templeSpiderMotion.hot.ts`. */
import { createRng } from '@/utils/rng'

export const CRAWL = {
  /** Belly off the face: a temple step's top comes ~19 through its wall's plane (`jungle/walls.ts`). */
  standoff: 22,
  /** How far the stone comes through the plane of a temple face or the passage's side; a ruin's face is its plane. */
  proud: 19,
  margin: 30,
  /** A dash's length (world units), the longest of a few tries. */
  distMin: 50,
  distSpan: 90,
  /** A dash takes `dashBase` + its length / `speed` seconds. */
  dashBase: 0.15,
  speed: 160,
  /** Seconds it freezes between dashes; the first, after its drop, is at least `pauseMin`. */
  pauseMin: 0.5,
  pauseSpan: 1.1,
  /** The drop: from this far up its wall onto its first spot, over `drop` seconds; never from above the wall's top (`CrawlRoute.drop`). */
  drop: 0.8,
  dropHeight: 140,
  /** Its body bobs this far off the face, `stride` times a second, while it dashes: the scuttle. */
  bob: 2.5,
  stride: 9,
  /** Dashes before the route repeats (its last returns to its first spot). */
  dashes: 14,
  turn: 0.12,
  /** One shot within `startleRadius` of it (the lanternfly's #928) scatters it: its clock runs `startleRate` times faster to the end of its pause. */
  startleRadius: 160,
  startleRate: 10,
} as const

export interface CrawlRoute {
  /** Where each pause is; the route loops back to the first. */
  u: number[]
  v: number[]
  pause: number[]
  dash: number[]
  /** Seconds of one loop of pauses and dashes, after the drop. */
  loop: number
  /** How far above its first spot the drop starts: `CRAWL.dropHeight`, cut to the wall's top (a 44-high passage wall has stone above it, #1247). */
  drop: number
}

export type CrawlPhase = 'drop' | 'pause' | 'dash'

export interface CrawlPose {
  u: number
  v: number
  off: number
  /** Radians in the wall's plane, 0 head up the wall, + turned towards -u (counter-clockwise seen from the front). */
  heading: number
  phase: CrawlPhase
}

/** Its route clock `moved` game seconds on; a startled one hurries through its pause (`CRAWL.startleRate`). */
export const crawlClock = (t: number, moved: number, startled: boolean) => t + moved * (startled ? CRAWL.startleRate : 1)

export const newCrawlPose = (): CrawlPose => ({ u: 0, v: 0, off: CRAWL.standoff, heading: 0, phase: 'pause' })

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export function crawlRoute(start: { u: number; v: number }, wall: { width: number; height: number }, seed: number): CrawlRoute {
  const rng = createRng(seed)
  const mu = Math.min(CRAWL.margin, wall.width / 2)
  const mv = Math.min(CRAWL.margin, wall.height / 2)
  const cu = (u: number) => clamp(u, mu, wall.width - mu)
  const cv = (v: number) => clamp(v, mv, wall.height - mv)
  const v0 = cv(start.v)
  const route: CrawlRoute = { u: [cu(start.u)], v: [v0], pause: [], dash: [], loop: 0, drop: Math.min(CRAWL.dropHeight, Math.max(0, wall.height - v0)) }
  for (let k = 0; k < CRAWL.dashes; k++) {
    const fromU = route.u[k]
    const fromV = route.v[k]
    route.pause.push((k === 0 ? CRAWL.pauseMin : CRAWL.pauseMin * 0.5) + rng() * CRAWL.pauseSpan)
    let toU = route.u[0]
    let toV = route.v[0]
    if (k < CRAWL.dashes - 1) {
      // The longest of a few tries: a dash into a corner is cut short by the margins.
      let best = -1
      for (let i = 0; i < 4 && best < CRAWL.distMin; i++) {
        const angle = rng() * Math.PI * 2
        const dist = CRAWL.distMin + rng() * CRAWL.distSpan
        const u = cu(fromU + Math.cos(angle) * dist)
        const v = cv(fromV + Math.sin(angle) * dist)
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
    route.dash.push(CRAWL.dashBase + Math.hypot(toU - fromU, toV - fromV) / CRAWL.speed)
  }
  route.loop = route.pause.reduce((a, b) => a + b, 0) + route.dash.reduce((a, b) => a + b, 0)
  return route
}
