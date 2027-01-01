import { BASE_VERTICAL_FOV, MAX_VERTICAL_FOV } from '@/track/cameraFov.hot'
import { describe, it, expect } from 'vitest'
import { BoxGeometry, DodecahedronGeometry, PlaneGeometry, Quaternion, Vector3, type BufferGeometry } from 'three'
import { createRng } from '@/utils/rng'
import { getAllLevels } from '@/levels/LevelRegistry'
import type { EnemyType } from '@/types/level'
import { SCORE_VALUES } from '@/levels/scoring'
import {
  BOSS_DEFEAT_BURST_OFFSETS,
  BOSS_PART_DEATH_STYLE,
  DEATH_SLOTS,
  drawnSlots,
  flashIntensity,
  nearSizeCap,
  FLASH_FALL,
  FLASH_RISE,
  GOLDEN_BALLOON_DEATH_STYLE,
  GOLDEN_TARGET_DEATH_STYLE,
  CHUNKS_PER_SLOT,
  DUST_PER_SLOT,
  DEATH_STYLES,
  GLOW_PER_SLOT,
  HOLD_LIFE,
  JELLY_CHARGED_DEATH_STYLE,
  KRAKEN_SPLASH_DEATH_STYLE,
  GUARDIAN_BREAK_DEATH_STYLE,
  GUARDIAN_DUST_CLOUD_DEATH_STYLE,
  nextAge,
  particleOffset,
  pickDeathSlot,
  pickMissSlot,
  MISS_SERIAL,
  MISS_SLOTS,
  sizeAt,
  dustSize,
  fallOf,
  styleCounts,
  particleSet,
  SHAPE_STRETCH,
  type DeathLayer,
  type DeathStyle,
  type ParticleSetName,
  type ParticleShape,
} from './deathStyles'
import { AXLE_STEAM_DEATH_STYLE, BLIMP_CRASH_DEATH_STYLE, PAPER, PARK_DUST_DEATH_STYLE } from './worldDeathStyles/themePark'
import { SNOW_BURST_DEATH_STYLE, ICE_BREAK_OUT_DEATH_STYLE, SNOWBALL_DEATH_STYLE, YETI_PART_DEATH_STYLE } from './worldDeathStyles/arctic'
import { WHALE_SPLASH_DEATH_STYLE } from '@/effects/worldDeathStyles/ocean'
import { DUNE_SLIDE_DUST_STYLE, SAND_BURST_DEATH_STYLE, SCORPION_SHARD_DEATH_STYLE } from '@/effects/worldDeathStyles/desert'
import { TITAN_PART_DEATH_STYLE, TITAN_BREAK_DEATH_STYLE, LAVA_BURST_DEATH_STYLE } from '@/effects/worldDeathStyles/volcanic'
import { MEDUSA_SNAKE_DEATH_STYLE, MEDUSA_CHALK_BURST_DEATH_STYLE } from '@/effects/worldDeathStyles/gym'
import { HELI_PART_DEATH_STYLE, HELI_SMOKE_DEATH_STYLE, HELI_CRASH_DEATH_STYLE, HOVER_DRONE_DEATH_STYLE } from '@/effects/worldDeathStyles/city'
import {
  ROC_BOLT_DEATH_STYLE,
  ROC_PART_DEATH_STYLE,
  ROC_THUNDER_DEATH_STYLE,
} from '@/effects/worldDeathStyles/sky'
import { GUARDIAN_DUST_DEATH_STYLE, GUARDIAN_PART_DEATH_STYLE, RUBBLE_DEATH_STYLE } from '@/effects/worldDeathStyles/jungle'
import { MEDUSA_DEFEAT_BURST_YS } from '@/entities/bosses/medusaMotion'
import { TITAN_BREAK_POINTS } from '@/entities/bosses/titanMotion.hot'
import { LIMP } from '@/entities/bosses/helicopterMotion.hot'
import { GUARDIAN_DEFEAT_BURSTS } from '@/entities/bosses/guardianMotion.hot'
import { WYRM_COIL_DUST_DEATH_STYLE, WYRM_CRYSTAL_DEATH_STYLE, WYRM_DUST_DEATH_STYLE, WYRM_ROCK_DEATH_STYLE } from '@/effects/worldDeathStyles/mine'
import { WYRM_DEFEAT } from '@/entities/bosses/wyrmMotion.hot'
import { ROC_DEFEAT_BURSTS } from '@/entities/bosses/stormRocMotion.hot'

/** Each enemy type's burst: the shared table's, and the ones its world's chunk ships, by their `name`. */
const WORLD_STYLES = Object.values(import.meta.glob<Record<string, unknown>>('./worldDeathStyles/*.ts', { eager: true }))
  .flatMap((mod) => Object.entries(mod))
  .filter((entry): entry is [string, DeathStyle] => ((entry[1] as DeathStyle).name ?? '') in SCORE_VALUES)
const STYLES = Object.fromEntries([...Object.entries(DEATH_STYLES), ...WORLD_STYLES.map(([, style]) => [style.name, style])]) as Record<EnemyType, DeathStyle>

const ALL: [string, DeathStyle][] = [
  ...Object.entries(STYLES),
  ['jellyCharged', JELLY_CHARGED_DEATH_STYLE],
  ['bossPart', BOSS_PART_DEATH_STYLE],
  ['bossDefeat', fallOf(PAPER)],
  ['goldenBalloon', GOLDEN_BALLOON_DEATH_STYLE],
  ['goldenTarget', GOLDEN_TARGET_DEATH_STYLE],
  ['krakenSplash', KRAKEN_SPLASH_DEATH_STYLE],
  ['whaleSplash', WHALE_SPLASH_DEATH_STYLE],
  ['scorpionShard', SCORPION_SHARD_DEATH_STYLE],
  ['sandBurst', SAND_BURST_DEATH_STYLE],
  ['duneSlideDust', DUNE_SLIDE_DUST_STYLE],
  ['parkDust', PARK_DUST_DEATH_STYLE],
  ['blimpCrash', BLIMP_CRASH_DEATH_STYLE],
  ['axleSteam', AXLE_STEAM_DEATH_STYLE],
  ['yetiPart', YETI_PART_DEATH_STYLE],
  ['snowBurst', SNOW_BURST_DEATH_STYLE],
  ['iceBreakOut', ICE_BREAK_OUT_DEATH_STYLE],
  ['snowball', SNOWBALL_DEATH_STYLE],
  ['titanPart', TITAN_PART_DEATH_STYLE],
  ['titanBreak', TITAN_BREAK_DEATH_STYLE],
  ['lavaBurst', LAVA_BURST_DEATH_STYLE],
  ['medusaSnake', MEDUSA_SNAKE_DEATH_STYLE],
  ['medusaChalkBurst', MEDUSA_CHALK_BURST_DEATH_STYLE],
  ['heliPart', HELI_PART_DEATH_STYLE],
  ['heliSmoke', HELI_SMOKE_DEATH_STYLE],
  ['heliCrash', HELI_CRASH_DEATH_STYLE],
  ['rocPart', ROC_PART_DEATH_STYLE],
  ['rocBolt', ROC_BOLT_DEATH_STYLE],
  ['rocThunder', ROC_THUNDER_DEATH_STYLE],
  ['guardianPart', GUARDIAN_PART_DEATH_STYLE],
  ['guardianBreak', GUARDIAN_BREAK_DEATH_STYLE],
  ['guardianDust', GUARDIAN_DUST_DEATH_STYLE],
  ['guardianDustCloud', GUARDIAN_DUST_CLOUD_DEATH_STYLE],
  ['rubble', RUBBLE_DEATH_STYLE],
  ['wyrmCrystal', WYRM_CRYSTAL_DEATH_STYLE],
  ['wyrmDust', WYRM_DUST_DEATH_STYLE],
  ['wyrmCoilDust', WYRM_COIL_DUST_DEATH_STYLE],
  ['wyrmRock', WYRM_ROCK_DEATH_STYLE],
]

describe('death styles', () => {
  it("every boss's defeat fits the pool with a slot to spare: its last part, its world's stuff and its own bursts", () => {
    // The stuff lives 3.2 s and every boss's own defeat bursts fire within it, so all of these overlap.
    const lastPart = 1
    const spareForAKill = 1
    // The Helicopter's: the smoke puffs alive at once as it falls, and its crash.
    const helicopter = Math.ceil(HELI_SMOKE_DEATH_STYLE.lifetime / Math.min(...LIMP.smokeEvery)) + 1
    const ownDefeatBursts = { magmaTitan: TITAN_BREAK_POINTS.length, medusa: MEDUSA_DEFEAT_BURST_YS.length, helicopter, stormRoc: ROC_DEFEAT_BURSTS, templeGuardian: GUARDIAN_DEFEAT_BURSTS, mineWyrm: WYRM_DEFEAT.bursts, other: 0 }
    for (const own of Object.values(ownDefeatBursts)) {
      expect(lastPart + BOSS_DEFEAT_BURST_OFFSETS.length + own + spareForAKill).toBeLessThanOrEqual(DEATH_SLOTS)
    }
    expect(styleCounts(fallOf(PAPER)).glow * BOSS_DEFEAT_BURST_OFFSETS.length).toBeGreaterThanOrEqual(180)
  })

  it("clears the Mine Wyrm's shards and grit from the view within half a second (#2854)", () => {
    for (const style of [WYRM_CRYSTAL_DEATH_STYLE, WYRM_COIL_DUST_DEATH_STYLE, WYRM_ROCK_DEATH_STYLE]) expect(style.lifetime).toBeLessThanOrEqual(0.5)
  })

  it('a golden balloon pops in gold: every confetti piece is a warm yellow, unlike a plain balloon', () => {
    const confetti = GOLDEN_BALLOON_DEATH_STYLE.layers.find((l) => l.shape === 'confetti')!
    for (const c of confetti.colors) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
      expect(r, c).toBeGreaterThan(200)
      expect(g, c).toBeGreaterThan(140)
      expect(b, c).toBeLessThan(g)
    }
    expect(GOLDEN_BALLOON_DEATH_STYLE.sound).toBe(DEATH_STYLES.balloon.sound)
  })

  it.each(ALL)('%s fits one pool slot and is well formed', (_, style) => {
    const { glow, chunks, dust } = styleCounts(style)
    expect(glow).toBeLessThanOrEqual(GLOW_PER_SLOT)
    expect(chunks).toBeLessThanOrEqual(CHUNKS_PER_SLOT)
    expect(dust).toBeLessThanOrEqual(DUST_PER_SLOT)
    expect(glow + chunks + dust).toBeGreaterThan(0)
    expect(style.lifetime).toBeGreaterThan(0)
    expect(style.scale).toBeGreaterThan(0)
    for (const l of style.layers) {
      expect(l.count).toBeGreaterThan(0)
      expect(l.colors.length).toBeGreaterThan(0)
      for (const c of l.colors) expect(c).toMatch(/^#[0-9a-f]{6}$/i)
      expect(l.speed[0]).toBeLessThanOrEqual(l.speed[1])
      expect(l.hold).toBeGreaterThanOrEqual(0)
      expect(l.hold).toBeLessThan(1)
      expect(l.size).toBeGreaterThan(0)
    }
  })

  it('every enemy type has one style, and one its world ships is on that enemy (#3215)', () => {
    expect([...Object.keys(DEATH_STYLES), ...WORLD_STYLES.map(([, style]) => style.name)].sort()).toEqual(Object.keys(SCORE_VALUES).sort())
    const enemies = import.meta.glob<string>('../entities/enemies/*.tsx', { eager: true, query: '?raw', import: 'default' })
    for (const [name, style] of WORLD_STYLES) {
      const type = style.name!
      expect(enemies[`../entities/enemies/${type[0].toUpperCase()}${type.slice(1)}.tsx`], type).toMatch(new RegExp(`deathStyle=\\{[^}]*\\b${name}\\}`))
    }
  })

  it('the enemy types of each level all look different', () => {
    for (const level of getAllLevels()) {
      const types = [...new Set(level.enemies.map((w) => w.type))]
      const shapes = types.map((t) => STYLES[t].layers.map((l) => `${l.shape}:${l.colors.join()}`).join('|'))
      expect(new Set(shapes).size, level.id).toBe(types.length)
    }
  })

  it("level 6's chalk is soft, gone in under 0.6 s and never over 4% of a phone's frame from one kill (#2775)", () => {
    const phone = { width: 390, height: 844 }
    /** The nearest its pests are shot from, world units, and the largest a dusty one is drawn. */
    const nearest = 300
    const biggest = 1.6
    const px = phone.height / 2 / Math.tan((BASE_VERTICAL_FOV * Math.PI) / 360) / nearest
    for (const type of ['rat', 'dustBunny', 'climber'] as const) {
      const style = DEATH_STYLES[type]
      expect(style.layers.some((l) => l.shape === 'mote')).toBe(false)
      const powder = style.layers.filter((l) => l.shape === 'dust')
      expect(powder).toHaveLength(1)
      const { life, speed, drag, size, hold } = powder[0]
      expect(life).toBeLessThan(0.6)
      const grown = type === 'dustBunny' ? biggest : 1
      for (let at = 0; at <= 1; at += 0.05) {
        const reach = (speed[1] * (1 - Math.exp(-drag * at * life!))) / drag + (size * dustSize(at, hold)) / 2
        expect(Math.PI * (reach * style.scale * grown * px) ** 2).toBeLessThan(0.04 * phone.width * phone.height)
      }
    }
  })

  it('golems and drakes throw 3–5 tumbling chunks', () => {
    for (const t of ['lavaGolem', 'infernalDrake'] as const) {
      const { chunks } = styleCounts(STYLES[t])
      expect(chunks).toBeGreaterThanOrEqual(3)
      expect(chunks).toBeLessThanOrEqual(5)
      expect(STYLES[t].layers.find((l) => l.shape === 'chunk')!.gravity).toBeGreaterThan(0)
    }
  })
})

describe('particle kinematics', () => {
  const v = { x: 10, y: 20, z: -5 }
  const out = { x: 0, y: 0, z: 0 }

  it('without drag or gravity moves at the launch velocity', () => {
    particleOffset(out, v, 0, 0, 2)
    expect(out).toEqual({ x: 20, y: 40, z: -10 })
  })

  it('drag caps the travel at v / drag', () => {
    particleOffset(out, v, 2, 0, 100)
    expect(out.x).toBeCloseTo(5)
    expect(out.y).toBeCloseTo(10)
  })

  it('gravity pulls down, negative gravity floats up', () => {
    particleOffset(out, { x: 0, y: 0, z: 0 }, 1, 10, 2)
    expect(out.y).toBeCloseTo(-20)
    particleOffset(out, { x: 0, y: 0, z: 0 }, 1, -10, 2)
    expect(out.y).toBeCloseTo(20)
  })

  it('size holds, then shrinks to 0 at the end of life', () => {
    expect(sizeAt(0, 0)).toBe(1)
    expect(sizeAt(0.5, 0.6)).toBe(1)
    expect(sizeAt(0.8, 0.6)).toBeCloseTo(0.5)
    expect(sizeAt(1, 0.6)).toBe(0)
    expect(sizeAt(0.5, 0)).toBeCloseTo(0.5)
  })

  it('a dust puff pops in, swells as it drifts and shrinks to nothing (#2006)', () => {
    expect(dustSize(0, 0.4)).toBe(0)
    expect(dustSize(0.4, 0.4)).toBeGreaterThan(dustSize(0.1, 0.4))
    expect(dustSize(0.4, 0.4)).toBeGreaterThan(1)
    expect(dustSize(1, 0.4)).toBe(0)
  })
})

describe('nextAge', () => {
  it('advances by game time', () => {
    expect(nextAge(0.2, 0.1, 1.5, false)).toBeCloseTo(0.3)
    expect(nextAge(0.2, 0, 1.5, false)).toBe(0.2)
  })

  it('stops at HOLD_LIFE while held, and never rewinds', () => {
    const holdAt = 2 * HOLD_LIFE
    expect(nextAge(0, 1, 2, true)).toBeCloseTo(holdAt)
    expect(nextAge(holdAt, 1, 2, true)).toBeCloseTo(holdAt)
    expect(nextAge(1.5, 1, 2, true)).toBe(1.5)
    expect(holdAt).toBeLessThan(2)
  })
})

describe('pickDeathSlot', () => {
  const idle = (serial: number) => ({ active: false, needsZero: false, serial })

  it('takes the first idle slot, clean', () => {
    expect(pickDeathSlot([{ active: true, needsZero: false, serial: 1 }, idle(0), idle(0)])).toEqual({ index: 1, clear: false })
  })

  it('clears a slot that expired this frame and is not zeroed yet (#228)', () => {
    const slots = [{ active: true, needsZero: false, serial: 2 }, { active: false, needsZero: true, serial: 1 }]
    expect(pickDeathSlot(slots)).toEqual({ index: 1, clear: true })
  })

  it('steals the oldest active slot when full, and clears it', () => {
    const slots = [3, 1, 2].map((serial) => ({ active: true, needsZero: false, serial }))
    expect(pickDeathSlot(slots)).toEqual({ index: 1, clear: true })
  })
})

describe('pickMissSlot (#2647)', () => {
  const kill = (serial: number) => ({ active: true, needsZero: false, serial })
  const puff = (serial: number) => kill(serial - MISS_SERIAL)
  const idle = { active: false, needsZero: false, serial: 0 }

  it('takes an idle slot, then its own oldest once its share is full', () => {
    expect(pickMissSlot([kill(1), idle])).toEqual({ index: 1, clear: false })
    const puffs = Array.from({ length: MISS_SLOTS }, (_, i) => puff(i + 5))
    expect(pickMissSlot([kill(1), ...puffs, idle])).toEqual({ index: 1, clear: true })
  })

  it('never takes a kill\'s slot, and a kill takes a puff\'s before any kill\'s', () => {
    expect(pickMissSlot([kill(1), kill(2)])).toBeNull()
    expect(pickDeathSlot([kill(1), kill(2), puff(9), kill(3)])).toEqual({ index: 2, clear: true })
  })
})

describe('drawnSlots', () => {
  const slot = (active: boolean) => ({ active, needsZero: !active, serial: 0 })

  it('draws one slot when the pool is idle', () => {
    expect(drawnSlots(Array.from({ length: DEATH_SLOTS }, () => slot(false)))).toBe(1)
  })

  it('draws up to the highest live slot, gaps included', () => {
    expect(drawnSlots([slot(true), slot(false), slot(true), slot(false)])).toBe(3)
    expect(drawnSlots(Array.from({ length: DEATH_SLOTS }, () => slot(true)))).toBe(DEATH_SLOTS)
  })
})

describe('scaleDeathStyle', () => {
  it('keeps a scaled copy traceable to its type style', async () => {
    const { scaleDeathStyle, unscaledDeathStyle, DEATH_STYLES } = await import('./deathStyles')
    const base = DEATH_STYLES.balloon
    const big = scaleDeathStyle(base, 1.5)
    expect(scaleDeathStyle(base, 1)).toBe(base)
    expect([big.scale, unscaledDeathStyle(big) === base]).toEqual([base.scale * 1.5, true])
  })
})

describe('nearSizeCap (#2465, #3269)', () => {
  /** A frame's focal terms (x, y): `fov` degrees down, `aspect` wide. */
  const focal = (fov: number, aspect: number): [number, number] => {
    const down = 1 / Math.tan((fov / 2) * (Math.PI / 180))
    return [down / aspect, down]
  }
  const [across] = focal(BASE_VERTICAL_FOV, 16 / 9)
  /** Each mesh's own corners, unstretched, as `ParticleExplosion` builds them. */
  const corners = (geometry: BufferGeometry) =>
    Array.from({ length: geometry.attributes.position.count }, (_, i) => new Vector3().fromBufferAttribute(geometry.attributes.position, i))
  const CORNERS: Record<ParticleSetName, Vector3[]> = {
    glow: corners(new BoxGeometry(1, 1, 1)), chunks: corners(new DodecahedronGeometry(0.6, 0)), dust: corners(new PlaneGeometry(1, 1)),
  }

  /** The area inside a set of screen points, by its width across 90 directions (Cauchy: a convex outline is as long as pi times its mean width; no outline holds more than a circle as long). */
  const areaAtMost = (points: [number, number][]) => {
    let widths = 0
    for (let d = 0; d < 90; d++) {
      const along = points.map(([x, y]) => x * Math.cos((d * Math.PI) / 90) + y * Math.sin((d * Math.PI) / 90))
      widths += Math.max(...along) - Math.min(...along)
    }
    return ((widths / 90) ** 2 * Math.PI) / 4
  }

  it.each([['a 16:9 screen', ...focal(BASE_VERTICAL_FOV, 16 / 9)], ['an upright phone', ...focal(MAX_VERTICAL_FOV, 390 / 844)], ['an iPad', ...focal(BASE_VERTICAL_FOV, 4 / 3)]])(
    'on %s no piece of a burst covers over a fiftieth of the frame, at any depth, turn or place in it', (_name, zx, zy) => {
      const rng = createRng(3269)
      let worst = 0
      for (const shape of Object.keys(SHAPE_STRETCH) as ParticleShape[]) {
        const set = particleSet({ shape } as DeathLayer)
        for (let n = 0; n < 60; n++) {
          const depth = 2 + rng() * 100
          const turn = new Quaternion().setFromAxisAngle(new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(), rng() * 7)
          if (set === 'dust') turn.identity()
          // Its middle anywhere in the frame, corners too: there perspective stretches it most.
          const at = new Vector3(((rng() * 2 - 1) * depth) / zx, ((rng() * 2 - 1) * depth) / zy, -depth)
          const size = nearSizeCap(depth, Math.min(zx, zy), set)
          const seen = CORNERS[set].map((c): [number, number] => {
            const v = c.clone().multiply(new Vector3(...SHAPE_STRETCH[shape])).multiplyScalar(size).applyQuaternion(turn).add(at)
            return [(v.x * zx) / -v.z, (v.y * zy) / -v.z]
          })
          worst = Math.max(worst, areaAtMost(seen) / 4)
        }
      }
      expect(worst).toBeLessThanOrEqual(0.02)
    })

  it.each(['glow', 'chunks', 'dust'] as const)('draws no %s at the lens or behind it', (set) => {
    expect(nearSizeCap(0, across, set)).toBe(0)
    expect(nearSizeCap(-20, across, set)).toBe(0)
  })

  it("leaves a downed drone's plating its own size from 60 units off", () => {
    const { layers, scale } = HOVER_DRONE_DEATH_STYLE
    const plate = layers.find((l) => l.shape === 'chunk')!
    expect(nearSizeCap(60, across, 'chunks')).toBeGreaterThan(plate.size * scale * 1.3)
  })

  it('leaves a jelly popped down the track at its own size', () => {
    const { layers, scale } = JELLY_CHARGED_DEATH_STYLE
    expect(nearSizeCap(200, across, 'glow')).toBeGreaterThan(layers[0].size * scale * 1.3)
  })

  it("a charged jelly's burst is still the bigger pop", () => {
    const reach = (s: DeathStyle) => Math.max(...s.layers.map((l) => l.speed[1])) * s.scale
    const pieces = (s: DeathStyle) => s.layers.reduce((n, l) => n + l.count, 0)
    expect(reach(JELLY_CHARGED_DEATH_STYLE)).toBeGreaterThan(2 * reach(DEATH_STYLES.jellyfish))
    expect(pieces(JELLY_CHARGED_DEATH_STYLE)).toBeGreaterThan(pieces(DEATH_STYLES.jellyfish))
  })
})

describe('flashIntensity', () => {
  it('peaks after the rise and fades out over a few 100 ms steps, never popping off in one (#2007)', () => {
    expect(flashIntensity(0, 8)).toBe(0)
    expect(flashIntensity(FLASH_RISE, 8)).toBeCloseTo(8)
    const steps = [0.05, 0.15, 0.25].map((t) => flashIntensity(t, 1))
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]).toBeLessThan(steps[i - 1])
      expect(steps[i]).toBeGreaterThan(0.1 * steps[i - 1])
    }
    expect(flashIntensity(FLASH_RISE + FLASH_FALL, 8)).toBe(0)
    expect(flashIntensity(1, 8)).toBe(0)
  })
})
