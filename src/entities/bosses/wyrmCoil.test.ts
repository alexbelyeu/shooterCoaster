import { describe, expect, it } from 'vitest'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { withCoil } from '@/track/setPieces'
import { MINE_LEVEL_TRACK } from '@/levels/environments/biomes/mine/mineLevel'
import { BASE_VERTICAL_FOV, fovForAspect } from '@/track/cameraFov.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { MINE_WYRM } from './bossSpecs'
import { COIL_CAR, COIL_REACH, WYRM_COIL, buildCoil, type CoilFrame } from './wyrmCoil'
import {
  COIL_BEATS, COIL_HEAD, COIL_LUNGE, COIL_PULSE, COIL_RISE, COIL_SLACK, COIL_TIRES, beatOpen, coilAngle, coilFrame, coilHarm, coilPoint, coilPose, coilSegmentS, headDrop, headPose, heartInView,
  pulseBetween, pulseTell, type CoilPose,
} from './wyrmCoil.hot'

const table = withCoil(buildArcTable(createTrackCurve(MINE_LEVEL_TRACK)), MINE_LEVEL_TRACK.coil)
const coil = buildCoil(table)!
const frame = (): CoilFrame => ({ cx: 0, cy: 0, cz: 0, nx: 0, nz: 0, bx: 0, by: 0, bz: 0, inner: 0, half: 0 })
const pose = (): CoilPose => ({ radius: 0, away: 0, down: 0 })
const P = () => ({ x: 0, y: 0, z: 0 })
const f = frame()
/** Over the helix's speed (`mineTrack.ts` `SPEED.helix`, 160), so the car rides on past where it fell. */
const RIDE_SPEED = 180
const p = pose()

/** The car's middle over the rails, every sample from the frames' start to past the span's end: its swept path. */
const path: number[][] = []
for (let i = 0; i < table.count; i++) {
  if (table.s[i] >= coil.start && table.s[i] <= coil.to + 400) path.push([table.x[i], table.y[i] + WYRM_COIL.axisUp, table.z[i]])
}
const toPath = (q: { x: number; y: number; z: number }) => {
  let best = Infinity
  for (const c of path) best = Math.min(best, Math.hypot(q.x - c[0], q.y - c[1], q.z - c[2]))
  return best
}
const carAt = (s: number) => {
  coilFrame(f, coil, s)
  return { x: f.cx, y: f.cy + f.half, z: f.cz }
}

/** Its segments' centres `since` s after it closed, `sinceDefeat` after it fell (-1 fighting). */
function body(since: number, sinceDefeat: number) {
  coilPose(p, since, sinceDefeat, pulseTell(since))
  const out: { q: { x: number; y: number; z: number }; reach: number; s: number }[] = []
  for (let i = 0; i < WYRM_COIL.segments; i++) {
    const s = coilSegmentS(coil, i)
    out.push({ q: coilPoint(P(), coilFrame(f, coil, s), coilAngle(coil, s, since), p), reach: COIL_REACH.segment, s })
  }
  return out
}

describe('the Wyrm coil (#1414)', () => {
  it('wraps level 10 helix last turns, and nothing on a track without a coil', () => {
    expect(coil.to - coil.from).toBeGreaterThan(800)
    expect(buildCoil(buildArcTable(createTrackCurve({ ...MINE_LEVEL_TRACK, coil: undefined })))).toBeNull()
    // Where the helix runs under its last turns the spiral wraps both
    expect(Math.max(...coil.frames.map((c) => c.half))).toBeGreaterThan(40)
  })

  it('keeps every segment clear of the car path as it closes and while it fights', () => {
    let worst = Infinity
    const times: [number, number][] = []
    for (let t = 0; t < 12; t += 0.1) times.push([t, -1])
    for (const [t, d] of times) {
      for (const b of body(t, d)) worst = Math.min(worst, toPath(b.q) - b.reach - COIL_CAR.radius)
    }
    expect(worst).toBeGreaterThanOrEqual(COIL_CAR.gap)
  })

  it('passes close round the car all along the span: a near miss', () => {
    let widest = 0
    const segs = body(5, -1)
    for (let s = coil.from + 100; s < coil.to - 100; s += 25) {
      const car = carAt(s)
      let near = Infinity
      for (const b of segs) near = Math.min(near, Math.hypot(b.q.x - car.x, b.q.y - car.y, b.q.z - car.z) - b.reach - COIL_CAR.radius)
      widest = Math.max(widest, near)
    }
    expect(widest).toBeLessThanOrEqual(COIL_CAR.nearMiss)
  })

  it('holds the heart in front of the rider, steady through the view\'s shake (#2028)', () => {
    const cam = { x: 100, y: 50, z: -20 }
    const look = { x: 0.6, y: -0.1, z: -Math.sqrt(1 - 0.37) }
    const heart = heartInView(P(), cam, look, 1 / 60, true)
    expect(Math.hypot(heart.x - cam.x, heart.y - cam.y, heart.z - cam.z)).toBeCloseTo(WYRM_COIL.heartAhead)
    expect(heart.x - cam.x).toBeCloseTo(look.x * WYRM_COIL.heartAhead)
    // A shake swings the look 2° either way each frame: the heart moves under a tenth of that from the view's centre.
    const shake = (2 * Math.PI) / 180
    let worst = 0
    for (let i = 0; i < 60; i++) {
      const a = i % 2 ? shake : -shake
      const shaken = { x: look.x * Math.cos(a) - look.z * Math.sin(a), y: look.y, z: look.x * Math.sin(a) + look.z * Math.cos(a) }
      heartInView(heart, cam, shaken, 1 / 60, false)
      worst = Math.max(worst, Math.hypot(heart.x - cam.x - look.x * WYRM_COIL.heartAhead, heart.z - cam.z - look.z * WYRM_COIL.heartAhead))
    }
    expect(worst).toBeLessThan(WYRM_COIL.heartAhead * shake * 0.1)
  })

  it('raises its head behind the heart as it closes (#2074)', () => {
    expect(headDrop(0)).toBeCloseTo(COIL_HEAD.under)
    expect(headDrop(COIL_HEAD.riseS)).toBe(0)
    expect(COIL_HEAD.riseS).toBeLessThan(COIL_RISE.riseS)
  })

  it('tells before each pulse: the coils clench, then the pulse fires once', () => {
    let pulses = 0
    for (let t = 1 / 60; t < 20; t += 1 / 60) {
      if (!pulseBetween(t - 1 / 60, t)) continue
      pulses++
      expect(pulseTell(t - 0.02)).toBeGreaterThan(0.95)
      expect(pulseTell(t + 0.05)).toBe(0)
    }
    expect(pulses).toBe(Math.floor((20 - COIL_PULSE.first) / COIL_PULSE.every))
    expect(pulseTell(COIL_RISE.riseS + 0.3)).toBe(0)
  })

  it('goes slack clear of the car riding on from where it fell', () => {
    let worst = Infinity
    for (let kill = coil.from; kill <= coil.to; kill += 50) {
      for (let d = 0; d <= COIL_SLACK.seconds; d += 0.1) {
        const car = carAt(kill + RIDE_SPEED * d)
        for (const b of body(6, d)) worst = Math.min(worst, Math.hypot(b.q.x - car.x, b.q.y - car.y, b.q.z - car.z) - b.reach - COIL_CAR.radius)
      }
    }
    expect(worst).toBeGreaterThanOrEqual(COIL_CAR.gap)
  })

  it('goes slack: wider and sunk when it falls, off the helix', () => {
    const fighting = body(6, -1)
    const slack = body(6, COIL_SLACK.seconds)
    const mean = (b: typeof slack, k: (q: { x: number; y: number; z: number }) => number) => b.reduce((a, x) => a + k(x.q), 0) / b.length
    expect(mean(slack, (q) => q.y)).toBeLessThan(mean(fighting, (q) => q.y) - 250)
    expect(mean(slack, toPath)).toBeGreaterThan(mean(fighting, toPath) + 150)
    expect(coilPose(pose(), 6, COIL_SLACK.seconds, 0).down).toBeGreaterThan(300)
  })

  describe('its beats (#2331)', () => {
    /** The view's half-width and half-height at the heart, desktop. */
    const FIT = [300, 170] as const
    const head = () => ({ at: P(), back: P() })
    const settled = (beat: number, side: number) => {
      const out = head()
      headPose(out, head(), beat, 5, side, FIT[0])
      return out
    }

    it('have a phase of the spec each, a heart or two back crystals, shut for under a second between', () => {
      const phases = COIL_BEATS.map((_, i) => MINE_WYRM.weakPoints.filter((w) => w.phase === i + 1).map((w) => w.id.split('-')[0]))
      expect(phases).toEqual(COIL_BEATS.map((b) => (b.heart ? ['heart'] : ['back', 'back'])))
      expect(new Set(MINE_WYRM.weakPoints.map((w) => w.phase)).size).toBe(COIL_BEATS.length + 1)
      for (let i = 1; i < COIL_BEATS.length; i++) expect([beatOpen(i, 0), beatOpen(i, 0.95)]).toEqual([false, true])
    })

    it('all fall to one hit a second before the run ends, each at its full hits to a rider at two (#3359)', () => {
      /** Seconds into the Coil its last heart breaks, the first shot `first` s into it. */
      const beaten = (every: number, first: number) => {
        let at = 0
        let t = first
        for (let beat = 0; beat < COIL_BEATS.length; beat++) {
          for (const w of MINE_WYRM.weakPoints.filter((w) => w.phase === beat + 1)) {
            for (let hp = w.hp; hp > 0; t += every) {
              if (beatOpen(beat, t - at)) hp -= coilHarm(t)
            }
          }
          at = t - every
        }
        return at
      }
      // The Coil closes at 42.5 s for a rider at one hit a second.
      for (const first of [0.1, 0.5, 0.9]) expect(42.5 + beaten(1, first), `from ${first} s`).toBeLessThan(RUN_SECONDS - 1)
      expect(beaten(0.5, 0.1)).toBeLessThan(COIL_TIRES.fromS)
    })

    it('hold each heart in the middle 60% of the view, on the side the lunge did not go', () => {
      for (const side of [1, -1]) {
        COIL_BEATS.forEach((b, i) => {
          if (!b.heart) return
          const { at, back } = settled(i, side)
          const x = (at.x - back.x * COIL_HEAD.behind) / FIT[0]
          const y = (at.y - back.y * COIL_HEAD.behind) / FIT[1]
          expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(0.5)
          if (b.heart[0]) expect(Math.sign(x)).toBe(-side)
        })
      }
    })

    it('keep its head in the view from beat to beat, on both sizes, never near the eye (#2854)', () => {
      for (const aspect of [960 / 540, 390 / 844]) {
        const up = Math.tan((fovForAspect(BASE_VERTICAL_FOV, aspect) * Math.PI) / 360)
        const fit = up * aspect * WYRM_COIL.heartAhead
        for (const side of [1, -1]) {
          const from = head()
          const out = head()
          headPose(from, head(), 0, 5, side, fit)
          for (let i = 1; i < COIL_BEATS.length; i++) {
            for (let t = 0; t <= COIL_LUNGE.moveS; t += 0.02) {
              headPose(out, from, i, t, side, fit)
              expect(Math.abs(out.at.x) / (up * aspect * out.at.z)).toBeLessThan(0.7)
              expect(Math.abs(out.at.y) / (up * out.at.z)).toBeLessThan(0.7)
              expect(Math.hypot(out.at.x, out.at.y, out.at.z)).toBeGreaterThan(WYRM_COIL.clearEye)
            }
            if (!COIL_BEATS[i].heart) expect(Math.sign(out.at.x)).toBe(side)
            Object.assign(from.at, out.at)
            Object.assign(from.back, out.back)
          }
        }
      }
    })
  })
})
