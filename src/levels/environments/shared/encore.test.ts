import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { ENCORE, encoreEndsAt } from '@/levels/bossWin'
import { COMBO_TIERS } from '@/combat/comboTiers'
import { ENCORE_POINTS, ENCORE_PRIZE, computeStars } from '@/levels/scoring'
import { RUN_SECONDS } from '@/levels/pacing'
import { shippedLevels } from '@/levels/shippedLevels'
import { MAX_VERTICAL_FOV } from '@/track/cameraFov.hot'
import { encore as arctic } from '../biomes/arctic/encore'
import { encore as city } from '../biomes/city/encore'
import { encore as desert } from '../biomes/desert/encore'
import { encore as gym } from '../biomes/gym/encore'
import { encore as jungle } from '../biomes/jungle/encore'
import { encore as mine } from '../biomes/mine/encore'
import { encore as ocean } from '../biomes/ocean/encore'
import { encore as sky } from '../biomes/sky/encore'
import { encore as volcanic } from '../biomes/volcanic/encore'
import { DROPS, FLIGHT, FLOURISH, HANGS, FLOATS, encorePrizeAt, prizeDue, prizeGone, yawToRider } from './encore.hot'
import { DUST_PER_SLOT, CHUNKS_PER_SLOT, GLINTS, GLOW_PER_SLOT, SHAPE_BODY, fallOf, styleCounts } from '@/effects/deathStyles'
import { frontFacingShare } from '@/testing/frontFacingShare'

const worlds = { desert, ocean, arctic, volcanic, gym, city, jungle, sky, mine }
const motions = new Set(Object.values(worlds).map((w) => w.motion ?? FLOATS))
const TOP_MULTIPLIER = COMBO_TIERS[COMBO_TIERS.length - 1].multiplier
const last = ENCORE_PRIZE.count - 1

/** The encore of a rider hitting `rate` prizes a second once they are in view, oldest first: when each left, the fewest to shoot, how many were shot. */
function play(lastCall: number, rate: number) {
  const out: number[] = []
  const shot = new Set<number>()
  let fewest = Infinity
  let next = 0
  let endedAt = lastCall
  for (let t = 0; t < lastCall; t += 1 / 60) {
    const up = () => out.map((_, i) => i).filter((i) => !shot.has(i) && !prizeGone(i, t - out[i]))
    while (prizeDue(out.length, up().length, t, lastCall)) out.push(t)
    const ready = up().filter((i) => t - out[i] >= FLIGHT)
    if (ready.length && t >= next) {
      shot.add(ready[0])
      next = Math.max(next, t) + 1 / rate
    }
    if (out.length && out.length <= last) fewest = Math.min(fewest, up().length)
    if (shot.size === ENCORE_PRIZE.count) {
      endedAt = t
      break
    }
  }
  return { out, fewest, shot: shot.size, endedAt }
}

describe('the encore (#2686)', () => {
  it('opens for up to 5 s when at least 4 s are left, and never runs past the timer', () => {
    expect(encoreEndsAt(50)).toBe(50 + ENCORE.seconds)
    expect(encoreEndsAt(RUN_SECONDS - 4.5)).toBe(RUN_SECONDS)
    expect(encoreEndsAt(RUN_SECONDS - 4)).toBe(RUN_SECONDS)
    expect(encoreEndsAt(RUN_SECONDS - 3.99)).toBeNull()
  })

  it('has 6 to 12 prizes, all out before the last call however little is shot', () => {
    expect(ENCORE_PRIZE.count).toBeGreaterThanOrEqual(6)
    expect(ENCORE_PRIZE.count).toBeLessThanOrEqual(12)
    for (const seconds of [4, 5]) for (const rate of [0.01, 1, 3, 6]) {
      const { out } = play(seconds - FLOURISH, rate)
      expect(out).toHaveLength(ENCORE_PRIZE.count)
      expect(seconds - FLOURISH - out[last]).toBeGreaterThan(FLIGHT + 0.5)
    }
  })

  it('keeps at least two up till the last is out, and at 3 hits a second all can be had in 5 s', () => {
    for (const seconds of [4, 5]) for (const rate of [0.01, 1, 3]) expect(play(seconds - FLOURISH, rate).fewest).toBeGreaterThanOrEqual(2)
    expect(play(5 - FLOURISH, 3).shot).toBe(ENCORE_PRIZE.count)
  })

  it('hangs every prize inside the view, an upright phone\'s included, and drops an unshot one out of it', () => {
    const eye = new Vector3(40, 90, -20)
    const from = new Vector3(400, 300, 900)
    const at = new Vector3()
    for (const [fov, aspect] of [[80, 16 / 9], [MAX_VERTICAL_FOV, 390 / 844]]) {
      const camera = new PerspectiveCamera(fov, aspect)
      camera.position.copy(eye)
      camera.lookAt(eye.x + 1, eye.y, eye.z + 2)
      camera.updateMatrixWorld()
      const look = camera.getWorldDirection(new Vector3())
      for (let i = 0; i <= last; i++) {
        for (const motion of motions) for (const still of [false, true]) {
          for (let age = FLIGHT; age <= HANGS; age += 0.1) {
            encorePrizeAt(i, age, from, eye, look, still, motion, at).project(camera)
            expect(Math.abs(at.x), `prize ${i}`).toBeLessThan(0.7)
            expect(Math.abs(at.y), `prize ${i}`).toBeLessThan(0.7)
          }
        }
        for (const motion of motions) if (i < last) expect(encorePrizeAt(i, HANGS + DROPS, from, eye, look, false, motion, at).project(camera).y).toBeLessThan(-1)
      }
    }
  })

  it('winds every prize to face out, the scarab\'s mirrored wing included (#2704)', () => {
    for (const [world, prizes] of Object.entries(worlds)) {
      expect(frontFacingShare(prizes.prize()), `${world} prize`).toBe(1)
      expect(frontFacingShare(prizes.last()), `${world} last`).toBe(1)
    }
  })

  it('turns a still prize\'s front to the rider whichever way he looks (#2704)', () => {
    for (const [x, y, z] of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-3, 1, 2], [2, -1, -5]]) {
      const look = new Vector3(x, y, z).normalize()
      const front = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), yawToRider(look))
      const back = look.clone().setY(0).normalize().negate()
      expect(front.distanceTo(back)).toBeCloseTo(0)
    }
  })

  it('is no star a run needs: a perfect run without it still earns three', () => {
    const levels = shippedLevels().filter((l) => l.mechanics?.encore)
    expect(levels.map((l) => l.id)).toEqual(['level2', 'level3', 'level4', 'level5', 'level6', 'level7', 'level8', 'level9', 'level10'])
    for (const l of levels) expect(computeStars((l.maxScore - ENCORE_POINTS) * TOP_MULTIPLIER, l.maxScore, l.starThresholds), l.id).toBe(3)
  })
})

describe('what the prizes burst into (#2859)', () => {
  it.each(Object.entries(worlds))("%s's burst fits a pool slot with its glints, and so does its boss's fall", (_, { burst }) => {
    for (const layers of [[GLINTS(['#ffffff']), ...burst], fallOf(burst).layers]) {
      const { glow, chunks, dust } = styleCounts({ layers, lifetime: 1, scale: 1, sound: 'pop' })
      expect(glow).toBeLessThanOrEqual(GLOW_PER_SLOT)
      expect(chunks).toBeLessThanOrEqual(CHUNKS_PER_SLOT)
      expect(dust).toBeLessThanOrEqual(DUST_PER_SLOT)
    }
  })

  it('is each world\'s own, in solid pieces: the paper is the fair\'s', () => {
    const looks = Object.values(worlds).map(({ burst }) => burst.map((l) => l.shape + l.colors.join()).join('|'))
    expect(new Set(looks).size).toBe(looks.length)
    for (const { burst } of Object.values(worlds)) {
      for (const { shape } of burst) expect(shape === 'dust' || SHAPE_BODY[shape]! > 1, shape).toBe(true)
    }
  })
})
