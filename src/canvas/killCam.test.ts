import { describe, expect, it } from 'vitest'
import { KILLCAM, createRing, cropRect, isBlank, killCamSize, planClip, playbackFrame, ringCapacity } from './killCam'
import { pushFrame, ringFate, sampleDue, windowDone, type KillCamRing } from './killCam.hot'

/** Runs the capture's rules over frames `dt` apart from 0 to `until`, the boss falling at `killAt`. */
function capture(ring: KillCamRing, dt: number, until: number, killAt: number, interval: number) {
  for (let now = 0; now <= until + 1e-9; now += dt) {
    if (ring.killAt < 0 && now >= killAt) ring.killAt = now
    if (windowDone(ring, now, KILLCAM.afterS)) break
    if (sampleDue(ring, now, interval)) pushFrame(ring, now)
  }
}

describe('kill-cam ring', () => {
  it('keeps every other frame at 60 fps for a 30 fps clip', () => {
    const ring = createRing(10)
    let kept = 0
    for (let f = 0; f < 12; f++) {
      if (sampleDue(ring, f / 60, 1 / 30)) {
        pushFrame(ring, f / 60)
        kept++
      }
    }
    expect(kept).toBe(6)
  })

  it('keeps every frame when frames come slower than the clip rate', () => {
    const ring = createRing(10)
    let kept = 0
    for (let f = 0; f < 5; f++) if (sampleDue(ring, f / 10, 1 / 30) && pushFrame(ring, f / 10) >= 0) kept++
    expect(kept).toBe(5)
  })

  it('overwrites the oldest slot once full', () => {
    const ring = createRing(3)
    for (let f = 0; f < 5; f++) pushFrame(ring, f)
    expect(ring.count).toBe(3)
    expect(ring.head).toBe(2)
    expect([...ring.stamps]).toEqual([3, 4, 2])
  })

  it('sizes the ring for the whole window, lean or full', () => {
    for (const lean of [false, true]) {
      const size = killCamSize(lean)
      expect(ringCapacity(size)).toBeGreaterThanOrEqual(size.fps * (KILLCAM.beforeS + KILLCAM.afterS))
      expect(size.width / size.height).toBeCloseTo(4 / 3)
    }
    expect(killCamSize(true).width).toBeLessThan(killCamSize(false).width)
  })
})

describe('kill-cam clip', () => {
  it('is the second before the kill to the second after, oldest first, after a long fight', () => {
    const size = killCamSize(false)
    const ring = createRing(ringCapacity(size))
    capture(ring, 1 / 60, 20, 15, 1 / size.fps)
    const plan = planClip(ring)
    expect(plan).not.toBeNull()
    if (!plan) return
    const at = plan.slots.map((s) => ring.stamps[s] - ring.killAt)
    expect(Math.min(...at)).toBeGreaterThanOrEqual(-KILLCAM.beforeS)
    expect(Math.min(...at)).toBeLessThan(-KILLCAM.beforeS + 0.1)
    expect(Math.max(...at)).toBeLessThanOrEqual(KILLCAM.afterS)
    expect(at.every((t, i) => i === 0 || t > at[i - 1])).toBe(true)
    expect(plan.stamps[0]).toBe(0)
    expect(at[plan.killIndex]).toBeGreaterThanOrEqual(0)
    expect(at[plan.killIndex - 1]).toBeLessThan(0)
  })

  it('is what there is when the boss falls soon after arriving', () => {
    const ring = createRing(ringCapacity(killCamSize(false)))
    capture(ring, 1 / 30, 5, 0.3, 1 / 30)
    const plan = planClip(ring)
    expect(plan?.stamps[0]).toBe(0)
    expect(plan && ring.stamps[plan.slots[0]]).toBe(0)
  })

  it('is nothing until the boss falls', () => {
    const ring = createRing(8)
    pushFrame(ring, 0)
    expect(planClip(ring)).toBeNull()
  })

  it('takes the last frame as the kill frame when none came after it', () => {
    const ring = createRing(8)
    pushFrame(ring, 0)
    pushFrame(ring, 0.1)
    ring.killAt = 0.5
    expect(planClip(ring)?.killIndex).toBe(1)
  })
})

describe('kill-cam ring fate', () => {
  it('keeps capturing while the run is on, the boss up or its window still open', () => {
    const ring = createRing(8)
    for (const phase of ['playing', 'paused', 'countdown'] as const) expect(ringFate(ring, 5, KILLCAM.afterS, phase)).toBe('keep')
    ring.killAt = 5
    expect(ringFate(ring, 5.5, KILLCAM.afterS, 'paused')).toBe('keep')
  })

  it('hands over the clip once the window is over, or at the results inside it', () => {
    const ring = createRing(8)
    ring.killAt = 5
    expect(ringFate(ring, 5 + KILLCAM.afterS, KILLCAM.afterS, 'playing')).toBe('clip')
    expect(ringFate(ring, 5.2, KILLCAM.afterS, 'results')).toBe('clip')
  })

  it('drops the ring when the run ends with the boss still up, or is quit (#1324)', () => {
    const ring = createRing(8)
    for (const phase of ['results', 'title', 'levelSelect'] as const) expect(ringFate(ring, 5, KILLCAM.afterS, phase)).toBe('drop')
    ring.killAt = 5
    expect(ringFate(ring, 5.2, KILLCAM.afterS, 'title')).toBe('drop')
  })
})

describe('kill-cam playback', () => {
  const stamps = [0, 0.1, 0.2, 0.3, 0.4]

  it('plays the clip at half speed', () => {
    expect(playbackFrame(stamps, 0)).toBe(0)
    expect(playbackFrame(stamps, 0.19)).toBe(0)
    expect(playbackFrame(stamps, 0.21)).toBe(1)
    expect(playbackFrame(stamps, 0.61)).toBe(3)
  })

  it('holds the last frame, then loops', () => {
    const loop = 0.4 / KILLCAM.speed + KILLCAM.holdS
    expect(playbackFrame(stamps, 0.81)).toBe(4)
    expect(playbackFrame(stamps, loop - 0.01)).toBe(4)
    expect(playbackFrame(stamps, loop + 0.01)).toBe(0)
    expect(playbackFrame(stamps, 3 * loop + 0.21)).toBe(1)
  })

  it('shows the one frame of a one-frame clip', () => {
    expect(playbackFrame([0], 3)).toBe(0)
  })
})

describe('kill-cam frames', () => {
  it('crops the middle 4:3 of a wide frame and of a tall one', () => {
    const out = { sx: 0, sy: 0, sw: 0, sh: 0 }
    expect(cropRect(1600, 900, 4 / 3, out)).toEqual({ sx: 200, sy: 0, sw: 1200, sh: 900 })
    expect(cropRect(390, 844, 4 / 3, out)).toEqual({ sx: 0, sy: 422 - 146.25, sw: 390, sh: 292.5 })
  })
})

describe('isBlank', () => {
  it('is an all-black picture, whatever its alpha, and no other', () => {
    expect(isBlank([0, 0, 0, 255, 0, 0, 0, 255])).toBe(true)
    expect(isBlank([0, 0, 0, 255, 0, 0, 1, 255])).toBe(false)
  })
})
