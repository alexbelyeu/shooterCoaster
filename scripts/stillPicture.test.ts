import { describe, expect, it } from 'vitest'
import { FLICKER_PROBE } from './flicker.mjs'
import { longestStill, pictures, stillLines, stillMetrics } from './stillPicture.mjs'

const { width, height } = FLICKER_PROBE
type Draw = (x: number, y: number) => number
const skyOverGround: Draw = (_, y) => (y < height / 2 ? 200 : 60)
const wallOnTheLeft: Draw = (x) => (x < width / 2 ? 30 : 180)

/** A probe every 0.1 s, as the review takes them. */
const ride = (seconds: number, at: (t: number) => Draw) =>
  Array.from({ length: Math.round(seconds * 10) + 1 }, (_, i) => {
    const t = i / 10
    const draw = at(t)
    return { t, luma: Buffer.from(Array.from({ length: width * height }, (_, k) => draw(k % width, Math.floor(k / width)))).toString('base64') }
  })
const still = (probes: ReturnType<typeof ride>) => longestStill(pictures(probes))

describe('longestStill', () => {
  it('finds the stretch before the picture changes', () => {
    const found = still(ride(10, (t) => (t < 7 ? skyOverGround : wallOnTheLeft)))
    expect(found?.start).toBe(0)
    expect(found?.end).toBeCloseTo(6.9, 0)
  })

  it('a flash, a passing enemy and a fade of the light leave the picture the same', () => {
    const found = still(ride(10, (t) => (x, y) => {
      if (t > 3 && t < 3.4) return 255
      if (Math.abs(x - t * 9) < 4 && y > 10 && y < 18) return 0
      return skyOverGround(x, y) * (1 - t / 20)
    }))
    expect(found?.seconds).toBeCloseTo(10, 5)
  })

  it('reads the same whichever step it starts on, under a flash on every fourth', () => {
    const probes = ride(10, (t) => (Math.round(t * 10) % 4 === 0 ? wallOnTheLeft : skyOverGround))
    expect(still(probes.slice(1))?.seconds).toBeCloseTo(9.9, 5)
    expect(still(probes.slice(2))?.seconds).toBeCloseTo(9.8, 5)
  })

  it('a slow pan ends the stretch once its last frame no longer looks like its first', () => {
    const pan = still(ride(20, (t) => (x) => 120 + 100 * Math.sin((x / width + t / 20) * 2 * Math.PI)))
    expect(pan?.seconds).toBeGreaterThan(1)
    expect(pan?.seconds).toBeLessThan(5)
  })

  it('ignores the gun swinging in its corner', () => {
    const found = still(ride(8, (t) => (x, y) => (x >= 66 && y >= 40 ? (t < 4 ? 0 : 255) : skyOverGround(x, y))))
    expect(found?.seconds).toBeCloseTo(8, 5)
  })

  it('looks only between the seconds asked for, and has no answer without a picture', () => {
    const all = pictures(ride(10, () => skyOverGround))
    expect(longestStill(all, 4, 6)?.seconds).toBeCloseTo(2, 5)
    expect(longestStill(all, 20, 30)).toBeNull()
    expect(longestStill(pictures([{ t: 0, luma: '' }]))).toBeNull()
  })
})

describe('stillMetrics', () => {
  const probes = ride(10, () => skyOverGround)

  it("measures the fight on its own steps, with the share that has at most one thing to shoot", () => {
    const samples = probes.map(({ t }) => ({ t, bossStage: t >= 6 && t < 8 ? 'active' : 'waiting', targets: t < 7 ? 1 : 3 }))
    const m = stillMetrics(samples, probes)
    expect(m.ride?.seconds).toBeCloseTo(10, 5)
    expect(m.fight?.start).toBeCloseTo(6, 5)
    expect(m.fightThinShare).toBe(0.5)
    expect(stillLines(m)).toEqual([
      'same picture longest: 10.0 s, 0.0-10.0 s',
      'same picture longest in the boss fight: 1.9 s, 6.0-7.9 s',
      'boss fight with at most one thing to shoot: 50%',
    ])
  })

  it('says nothing of a fight that never came', () => {
    const m = stillMetrics(probes.map(({ t }) => ({ t, bossStage: null, targets: 2 })), probes)
    expect(m).toMatchObject({ fight: null, fightThinShare: null })
    expect(stillLines(m)).toHaveLength(1)
  })
})
