/** The temple spider's pose each frame on its `crawlRoute` (`templeSpiderMotion.ts`, built once at mount). */
import { CRAWL, type CrawlPose, type CrawlRoute } from './templeSpiderMotion'

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const ease = (x: number) => x * x * (3 - 2 * x)

/** Heading of a move by (du, dv) across the wall. */
const headingOf = (du: number, dv: number) => Math.atan2(-du, dv)

function turnTo(from: number, to: number, x: number): number {
  let d = to - from
  d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2
  return from + d * ease(clamp(x, 0, 1))
}

/** The heading of dash `k` of `route`, from its spot to the next (the last back to the first). */
function dashHeading(route: CrawlRoute, k: number): number {
  const next = (k + 1) % route.dash.length
  return headingOf(route.u[next] - route.u[k], route.v[next] - route.v[k])
}

/** Into `out`. `t` is game seconds since it mounted, so a paused clock holds it still. */
export function crawlPose(route: CrawlRoute, t: number, out: CrawlPose): CrawlPose {
  if (t < CRAWL.drop) {
    // Down its thread, head first, slowing onto its spot.
    const p = Math.max(0, t) / CRAWL.drop
    out.u = route.u[0]
    out.v = route.v[0] + CRAWL.dropHeight * (1 - ease(p))
    out.off = CRAWL.standoff
    out.heading = Math.PI
    out.phase = 'drop'
    return out
  }
  let tau = (t - CRAWL.drop) % route.loop
  const n = route.dash.length
  for (let k = 0; k < n; k++) {
    const arrived = k === 0 ? (t - CRAWL.drop < route.loop ? Math.PI : dashHeading(route, n - 1)) : dashHeading(route, k - 1)
    if (tau < route.pause[k]) {
      out.u = route.u[k]
      out.v = route.v[k]
      out.off = CRAWL.standoff
      // Turns to its next dash as the pause ends: frozen, then a twitch round and off.
      out.heading = turnTo(arrived, dashHeading(route, k), (tau - route.pause[k]) / CRAWL.turn + 1)
      out.phase = 'pause'
      return out
    }
    tau -= route.pause[k]
    if (tau < route.dash[k] || k === n - 1) {
      const p = Math.min(1, tau / route.dash[k])
      const toU = k === n - 1 ? route.u[0] : route.u[k + 1]
      const toV = k === n - 1 ? route.v[0] : route.v[k + 1]
      out.u = route.u[k] + (toU - route.u[k]) * p
      out.v = route.v[k] + (toV - route.v[k]) * p
      out.off = CRAWL.standoff + CRAWL.bob * Math.abs(Math.sin(Math.PI * CRAWL.stride * tau))
      out.heading = dashHeading(route, k)
      out.phase = 'dash'
      return out
    }
    tau -= route.dash[k]
  }
  return out
}
