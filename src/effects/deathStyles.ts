/** Per-enemy-type death effects drawn by the pooled `ParticleExplosion`; pure, so unit-tested. */
import type { EnemyType } from '@/types/level'
import type { KillSound } from '@/audio/sfxDesign'
import type { Vec3 } from '@/utils/vec3'
import { DUST_CHALK, DUST_DARK, DUST_GREY, DUST_LIGHT } from '@/entities/enemies/enemyPalette'

/** `chunk` layers draw in the lit chunk mesh; every other shape is a stretched unlit box. */
export type ParticleShape = 'spark' | 'mote' | 'confetti' | 'feather' | 'drop' | 'chunk'

export interface DeathLayer {
  shape: ParticleShape
  count: number
  /** Each particle picks one. */
  colors: readonly string[]
  /** Colour multiplier for unlit shapes; above ~1.5 it blooms. */
  glow: number
  /** World units / s, in a random direction. */
  speed: readonly [number, number]
  /** Added upward launch speed, units / s. */
  up: number
  /** Velocity decay rate, 1 / s. */
  drag: number
  /** Units / s²; negative rises (smoke, motes). */
  gravity: number
  size: number
  /** Largest tumble rate, rad / s. */
  spin: number
  /** Fraction of the lifetime spent at full size before shrinking away. */
  hold: number
}

export interface DeathStyle {
  layers: readonly DeathLayer[]
  /** Seconds of game time. */
  lifetime: number
  /** Multiplies every layer's speed, up, gravity and size. */
  scale: number
  /** Emitted this far above the enemy's origin (ground enemies stand on it). */
  lift: number
  /** Peak intensity of the pool's one flash light. */
  flash: number
  flashColor: string
  sound: KillSound
  /** What the e2e death probe calls a style kept out of this table (one a world's chunk ships: the thunderhead's, #1401). */
  name?: string
}

/**
 * Concurrent explosions; unlit particles and chunks per explosion. The Magma Titan's defeat, the busiest moment,
 * takes 9 (its crown, 4 confetti, 4 break bursts): 10 leaves one for a kill alongside (`deathStyles.test.ts`).
 */
const scaledFrom = new WeakMap<DeathStyle, DeathStyle>()

/** A scaled enemy's copy of its type's style (EnemyBase `scale`): remembers the original, so the e2e hook still names it by type. */
export function scaleDeathStyle(style: DeathStyle, scale: number): DeathStyle {
  if (scale === 1) return style
  const copy = { ...style, scale: style.scale * scale }
  scaledFrom.set(copy, style)
  return copy
}

/** The style a `scaleDeathStyle` copy came from, or the style itself. */
export function unscaledDeathStyle(style: DeathStyle): DeathStyle {
  return scaledFrom.get(style) ?? style
}

export const DEATH_SLOTS = 10
export const GLOW_PER_SLOT = 48
export const CHUNKS_PER_SLOT = 12

/** e2e `holdFeedback`: an explosion stops ageing at this fraction of its lifetime (spread out, still full size). */
export const HOLD_LIFE = 0.22

export const SHAPE_STRETCH: Record<ParticleShape, readonly [number, number, number]> = {
  spark: [1, 1, 1],
  mote: [1, 1, 1],
  confetti: [1, 0.65, 0.1],
  feather: [0.3, 1.4, 0.06],
  drop: [0.5, 1.3, 0.5],
  chunk: [1, 0.8, 0.9],
}

export function isChunk(layer: DeathLayer): boolean {
  return layer.shape === 'chunk'
}

/** Offset from the origin after `t` s: exponential drag on the launch velocity, plus gravity (ignoring drag). */
export function particleOffset(out: Vec3, v: Vec3, drag: number, gravity: number, t: number): Vec3 {
  const f = drag > 0 ? (1 - Math.exp(-drag * t)) / drag : t
  out.x = v.x * f
  out.y = v.y * f - 0.5 * gravity * t * t
  out.z = v.z * f
  return out
}

/** Size factor at `life` (0–1): 1 until `hold`, then linearly to 0. */
export function sizeAt(life: number, hold: number): number {
  if (life <= hold) return life < 0 ? 0 : 1
  if (life >= 1) return 0
  return 1 - (life - hold) / (1 - hold)
}

/** While e2e holds feedback, ageing stops at `HOLD_LIFE` (never rewinds). */
export function nextAge(age: number, dt: number, lifetime: number, held: boolean): number {
  if (!held) return age + dt
  const holdAt = lifetime * HOLD_LIFE
  return age >= holdAt ? age : Math.min(age + dt, holdAt)
}

/** What `explode()` needs to know of a pool slot. */
export interface SlotState {
  active: boolean
  /** Expired, its instances not yet zeroed (that happens on the next frame). */
  needsZero: boolean
  /** Activation order. */
  serial: number
}

/**
 * The slot a new death takes: the first idle one, else the oldest. `clear` says its instances still hold the
 * last death's matrices (stolen, or expired this frame), so they must be zeroed before the new style launches
 * fewer of them (#228).
 */
export function pickDeathSlot(slots: readonly SlotState[]): { index: number; clear: boolean } {
  let index = slots.findIndex((slot) => !slot.active)
  if (index < 0) {
    index = 0
    for (let i = 1; i < slots.length; i++) if (slots[i].serial < slots[index].serial) index = i
  }
  const slot = slots[index]
  return { index, clear: slot.active || slot.needsZero }
}

/**
 * Slots the pool draws: up to the highest live one (at least one, so the programs stay in use). `pickDeathSlot` fills
 * the lowest free slot first, so an idle pool draws one slot's instances instead of all `DEATH_SLOTS` at zero scale.
 */
export function drawnSlots(slots: readonly SlotState[]): number {
  for (let i = slots.length - 1; i > 0; i--) if (slots[i].active) return i + 1
  return 1
}

/** A burst layer with the defaults filled in (the world chunks' own styles build theirs with it). */
export const layer = (l: Partial<DeathLayer> & Pick<DeathLayer, 'shape' | 'count' | 'colors' | 'speed'>): DeathLayer => ({
  glow: 1, up: 0, drag: 2.5, gravity: 0, size: 2, spin: 0, hold: 0, ...l,
})

const FIRE = layer({ shape: 'spark', count: 30, colors: ['#ff5a2a', '#ffaa22'], glow: 3, speed: [10, 110], drag: 2.4, size: 2.4 })

/** The pre-#29 fireball, in gold. */
export const BOSS_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    { ...FIRE, colors: ['#ffd700', '#ffb020'] },
    layer({ shape: 'spark', count: 15, colors: ['#ffffff'], glow: 4, speed: [60, 180], up: 90, drag: 1.2, gravity: 200, size: 0.6 }),
  ],
  lifetime: 1.5, scale: 1, lift: 0, flash: 8, flashColor: '#ffaa44', sound: 'pop',
}

/** The Kraken's splashes (pads, slams, surfacing, the head going down): a shark's splash, over twice the size, in the ocean's foam and cyan. */
export const KRAKEN_SPLASH_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'drop', count: 40, colors: ['#ffffff', '#c8f8ff', '#5fe8f8'], glow: 1.9, speed: [15, 55], up: 95, drag: 0.5, gravity: 150, size: 3.5, hold: 0.6 }),
    layer({ shape: 'mote', count: 8, colors: ['#eafcff', '#9ff4ff'], glow: 1.4, speed: [20, 50], drag: 2.5, size: 4, hold: 0.3 }),
  ],
  lifetime: 1.8, scale: 2.4, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'splash',
}

/** A jellyfish popped at full charge (#1374): its motes, twice the size, burst out in its charge's cyan-white with a spark ring. */
export const JELLY_CHARGED_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 34, colors: ['#ffffff', '#bff8ff', '#7af0ff', '#ff7ae0'], glow: 3.2, speed: [10, 50], drag: 1.6, gravity: -14, size: 3.4, hold: 0.35 }),
    layer({ shape: 'spark', count: 14, colors: ['#ffffff', '#bff8ff'], glow: 4, speed: [70, 120], drag: 2.2, size: 1.2, hold: 0.1 }),
  ],
  lifetime: 2.2, scale: 2, lift: 0, flash: 9, flashColor: '#bff8ff', sound: 'hiss',
}

/** Ocean's breaching whale crashing back (#793), ~3.7 km off: the Kraken's splash, a plume ~300 units high. */
export const WHALE_SPLASH_DEATH_STYLE: DeathStyle = { ...KRAKEN_SPLASH_DEATH_STYLE, scale: 10 }

/** The freed whale ramming the Kraken under the sea (#1486): a cloud of bubbles bursting out of the blow and rising. */
export const WHALE_RAM_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 60, colors: ['#ffffff', '#d8fbff', '#8ff0ff'], glow: 1.6, speed: [20, 70], up: 20, drag: 1.8, gravity: -40, size: 4, hold: 0.4 }),
    layer({ shape: 'drop', count: 16, colors: ['#eafcff', '#9ff4ff'], glow: 1.2, speed: [40, 90], drag: 2.2, gravity: -20, size: 3, hold: 0.2 }),
  ],
  lifetime: 2.2, scale: 3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'splash',
}

/** The Giant Scorpion's broken claws and tail segments: plum-black chitin and amber joint shards in a puff of sand. */
export const SCORPION_SHARD_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: ['#2a1626', '#3a1622', '#e0701e'], speed: [30, 85], up: 50, drag: 0.6, gravity: 160, size: 6, spin: 9, hold: 0.7 }),
    layer({ shape: 'mote', count: 30, colors: ['#e2c58f', '#c9a46a', '#f0d9a8'], glow: 1.2, speed: [10, 60], up: 12, drag: 2.4, gravity: -3, size: 5, hold: 0.2 }),
    layer({ shape: 'spark', count: 10, colors: ['#ffb347'], glow: 3, speed: [60, 140], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.7, scale: 2.2, lift: 0, flash: 3, flashColor: '#ffb060', sound: 'crunch',
}

/** Sand thrown up where the scorpion bursts out, stabs or goes under: big slow motes and a few clods, no flash. */
export const SAND_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 40, colors: ['#e2c58f', '#d4ae74', '#c9a46a', '#f0d9a8'], glow: 1.05, speed: [15, 70], up: 45, drag: 1.8, gravity: 20, size: 7, hold: 0.45 }),
    layer({ shape: 'chunk', count: 8, colors: ['#c9a46a', '#a98058'], speed: [25, 70], up: 80, drag: 0.5, gravity: 170, size: 5, spin: 5, hold: 0.7 }),
  ],
  lifetime: 1.9, scale: 3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

/** Level 1's runaway wheel (#1372) through a stall or into the carousel: lawn dust and splinters of painted board. */
export const PARK_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 36, colors: ['#c8b48a', '#b39d72', '#d9c9a3'], glow: 0.9, speed: [15, 60], up: 40, drag: 1.8, gravity: 15, size: 8, hold: 0.45 }),
    layer({ shape: 'chunk', count: 10, colors: ['#ff4444', '#ffaa00', '#f5e6c8', '#8b5a2b'], speed: [30, 80], up: 90, drag: 0.5, gravity: 170, size: 5, spin: 8, hold: 0.7 }),
  ],
  lifetime: 1.9, scale: 4, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

/** The runaway wheel's axle giving: a puff of steam off the hub and a few sparks. */
export const AXLE_STEAM_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 30, colors: ['#f2f2f2', '#dcdcdc', '#c8c8c8'], glow: 1.1, speed: [10, 50], up: 25, drag: 2, gravity: -14, size: 10, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#ffd27a', '#ffb347'], glow: 3, speed: [60, 140], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.6, scale: 3, lift: 0, flash: 1.5, flashColor: '#ffe0a0', sound: 'snap',
}

const BALLOON_CONFETTI = ['#ff3b6b', '#ffd23f', '#3bc9ff', '#7dff6a', '#c86bff']
const BALLOON_POP = (colors: readonly string[], sparkColors: readonly string[]): readonly DeathLayer[] => [
  layer({ shape: 'confetti', count: 40, colors, glow: 1.6, speed: [30, 90], up: 20, drag: 3, gravity: 18, size: 5, spin: 9, hold: 0.6 }),
  layer({ shape: 'spark', count: 8, colors: sparkColors, glow: 4, speed: [80, 140], drag: 4, size: 1.6 }),
]

/** A golden bonus balloon: the balloon's pop in gold leaf, with a warmer, brighter flash. */
export const GOLDEN_BALLOON_DEATH_STYLE: DeathStyle = {
  layers: BALLOON_POP(['#ffd700', '#ffc21a', '#ffe680', '#e0a010'], ['#fff4c0']),
  lifetime: 1.8, scale: 1, lift: 0, flash: 5, flashColor: '#ffcc44', sound: 'pop',
}

/** A shot mirror in the Hall of Mirrors (#1369): silver glass shards and a glint, at the tube's small scale. */
export const MIRROR_SHATTER_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'confetti', count: 26, colors: ['#eef4ff', '#c8d4e8', '#9fb0c8', '#ffffff'], glow: 1.6, speed: [40, 120], up: 20, drag: 1.8, gravity: 160, size: 5, spin: 12, hold: 0.5 }),
    layer({ shape: 'spark', count: 8, colors: ['#ffffff', '#dff0ff'], glow: 3, speed: [60, 140], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.4, scale: 0.12, lift: 0, flash: 2, flashColor: '#dff0ff', sound: 'shatter',
}

/** The hidden golden target (#1304): a ring of gold sparks flung wide, then the gold leaf, brighter than a golden balloon's pop. */
export const GOLDEN_TARGET_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 16, colors: ['#fff4c0', '#ffd700'], glow: 5, speed: [140, 240], drag: 3, size: 2 }),
    layer({ shape: 'confetti', count: 32, colors: ['#ffd700', '#ffc21a', '#ffe680', '#e0a010'], glow: 2, speed: [40, 120], up: 30, drag: 3, gravity: 18, size: 5, spin: 9, hold: 0.6 }),
  ],
  lifetime: 1.8, scale: 1, lift: 0, flash: 6, flashColor: '#ffdd55', sound: 'pop',
}

/**
 * A boss's defeat: a fairground confetti shower. One slot holds 48 pieces, so `BossBase` fires it at each of
 * `BOSS_DEFEAT_BURST_OFFSETS` (4 of the pool's `DEATH_SLOTS`) to spread ~190 pieces across the boss. No flash, no sound
 * of its own: the defeat's sting plays it.
 */
export const BOSS_DEFEAT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({
      shape: 'confetti', count: 48, colors: ['#ff3355', '#ffd23f', '#33c3ff', '#7cff4f', '#ff7a1a', '#c86bff', '#ffffff'],
      glow: 1.2, speed: [120, 380], up: 160, drag: 1, gravity: 70, size: 12, spin: 14, hold: 0.8,
    }),
  ],
  lifetime: 3.2, scale: 1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'pop',
}

/** Where `BOSS_DEFEAT_DEATH_STYLE` bursts, around the boss body's centre (world axes). */
export const BOSS_DEFEAT_BURST_OFFSETS: readonly Vec3[] = [
  { x: -150, y: 30, z: 0 },
  { x: -50, y: -30, z: 30 },
  { x: 50, y: 30, z: -30 },
  { x: 150, y: -30, z: 0 },
]

const SNOW_CRUMBLE = (ice: string): readonly DeathLayer[] => [
  // The puff (#1343): a soft cloud of powder that hangs where it stood.
  layer({ shape: 'mote', count: 12, colors: ['#ffffff', '#eef4ff'], glow: 1.1, speed: [6, 24], up: 18, drag: 2.6, gravity: -5, size: 9, hold: 0.5 }),
  layer({ shape: 'chunk', count: 9, colors: ['#f4f8ff', '#e2ecf8', ice], speed: [25, 70], up: 30, drag: 0.8, gravity: 140, size: 5.5, spin: 6, hold: 0.7 }),
  layer({ shape: 'mote', count: 28, colors: ['#ffffff', '#dbe9ff'], glow: 1.3, speed: [10, 60], drag: 2.2, gravity: -6, size: 3, hold: 0.2 }),
]

/** A shot snowball: a snowman's crumble, a little smaller, from its centre. */
export const SNOWBALL_DEATH_STYLE: DeathStyle = {
  layers: SNOW_CRUMBLE('#9fd8ff'), lifetime: 1.5, scale: 1.4, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

/** The Yeti's broken fists: navy knuckle chunks and fur in a burst of snow, with an ice-blue glint. */
export const YETI_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: ['#1d2a4a', '#2c3c62', '#e8eef7'], speed: [30, 85], up: 50, drag: 0.6, gravity: 160, size: 6, spin: 8, hold: 0.7 }),
    layer({ shape: 'mote', count: 30, colors: ['#ffffff', '#dbe9ff', '#b8cce4'], glow: 1.3, speed: [10, 65], up: 12, drag: 2.2, gravity: -4, size: 5, hold: 0.25 }),
    layer({ shape: 'spark', count: 10, colors: ['#8fe0ff'], glow: 3, speed: [60, 140], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.7, scale: 2.2, lift: 0, flash: 3, flashColor: '#a8e4ff', sound: 'crunch',
}

/** Snow kicked up where the Yeti climbs out, lands from a lope or falls: big slow motes and clods, no flash. */
export const SNOW_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 40, colors: ['#ffffff', '#eef4ff', '#dbe7f6'], glow: 1.1, speed: [15, 70], up: 45, drag: 1.8, gravity: 20, size: 7, hold: 0.45 }),
    layer({ shape: 'chunk', count: 8, colors: ['#e8eef7', '#c9d6e8'], speed: [25, 70], up: 80, drag: 0.5, gravity: 170, size: 5, spin: 5, hold: 0.7 }),
  ],
  lifetime: 1.9, scale: 3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

/** A frozen snowman breaking out of the ice cave's wall (#1382, `IceCave.tsx`): ice shards and snow off the wall, a cold blue flash. */
export const ICE_BREAK_OUT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: ['#cfeaff', '#9fd8ff', '#f4f8ff'], speed: [40, 110], up: 40, drag: 0.6, gravity: 160, size: 6, spin: 9, hold: 0.7 }),
    layer({ shape: 'mote', count: 28, colors: ['#ffffff', '#dbe9ff'], glow: 1.3, speed: [10, 60], drag: 2.2, gravity: -6, size: 3, hold: 0.2 }),
    layer({ shape: 'spark', count: 10, colors: ['#bfe6ff', '#8fe0ff'], glow: 3, speed: [60, 150], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.1, scale: 2.2, lift: 0, flash: 3, flashColor: '#bfe6ff', sound: 'crunch',
}

/** Flash Freeze (#1381): an ice statue shot (or a flier's meeting the snow) bursts into clear blue shards with a cold glint. */
export const ICE_SHATTER_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 12, colors: ['#bfe8ff', '#8fd0f5', '#e8f8ff'], speed: [35, 95], up: 40, drag: 0.5, gravity: 170, size: 5, spin: 11, hold: 0.7 }),
    layer({ shape: 'confetti', count: 18, colors: ['#e8f8ff', '#a8e4ff'], glow: 1.8, speed: [30, 90], drag: 2.4, gravity: 60, size: 3, spin: 14, hold: 0.4 }),
    layer({ shape: 'mote', count: 16, colors: ['#ffffff', '#dbefff'], glow: 1.3, speed: [10, 45], drag: 2.4, gravity: -4, size: 3, hold: 0.2 }),
  ],
  lifetime: 1.5, scale: 1.4, lift: 0, flash: 2.5, flashColor: '#a8e4ff', sound: 'shatter',
}

/** Flash Freeze's kill (#1381): no burst, the enemy stands as ice; a breath of frost as it freezes. */
export const FREEZE_DEATH_LAYERS: readonly DeathLayer[] = [
  layer({ shape: 'mote', count: 18, colors: ['#ffffff', '#dbefff', '#a8e4ff'], glow: 1.4, speed: [10, 40], drag: 2.6, gravity: -6, size: 3.5, hold: 0.25 }),
]

/** A lava golem's death; the Titan's parts throw more of the same. */
const LAVA_CHUNKS = (count: number) =>
  layer({ shape: 'chunk', count, colors: ['#1c1412', '#2e1c16', '#4a2414', '#ff6a10'], speed: [30, 80], up: 50, drag: 0.4, gravity: 130, size: 9, spin: 4, hold: 0.75 })
const LAVA_SPARKS = (count: number) =>
  layer({ shape: 'spark', count, colors: ['#ff6a10', '#ffb030', '#ff3a08', '#fff0c0'], glow: 3.5, speed: [30, 130], up: 60, drag: 1.4, gravity: 120, size: 2.6, hold: 0.2 })

/** The Magma Titan's vents, heart and crown: a lava golem's death, bigger. */
export const TITAN_PART_DEATH_STYLE: DeathStyle = {
  layers: [LAVA_CHUNKS(8), LAVA_SPARKS(40)],
  lifetime: 1.9, scale: 3.4, lift: 0, flash: 8, flashColor: '#ff6a20', sound: 'crunch',
}

/** The Titan breaking apart: the pool's biggest lava-chunk burst, a few at once over its body. */
export const TITAN_BREAK_DEATH_STYLE: DeathStyle = {
  layers: [LAVA_CHUNKS(12), LAVA_SPARKS(48)],
  lifetime: 2.6, scale: 6, lift: 0, flash: 10, flashColor: '#ffb060', sound: 'crunch',
}

/** A lava bomb shot in the air (#1377): the Titan's break burst with a bright flash, so the airburst reads over its kills. */
export const LAVA_BOMB_AIRBURST_DEATH_STYLE: DeathStyle = { ...TITAN_BREAK_DEATH_STYLE, lifetime: 2, scale: 5, flash: 12, flashColor: '#ffc070' }

/** Lava heaving where the Titan climbs out: sparks and a few clots, no flash. */
export const LAVA_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 36, colors: ['#ff6a10', '#ff3a08', '#ffb030'], glow: 3, speed: [20, 90], up: 110, drag: 1, gravity: 160, size: 3.2, hold: 0.3 }),
    layer({ shape: 'chunk', count: 6, colors: ['#ff6a10', '#4a2414'], speed: [20, 60], up: 90, drag: 0.5, gravity: 170, size: 7, spin: 4, hold: 0.7 }),
  ],
  lifetime: 1.6, scale: 3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'hiss',
}

/** A fire imp diving into a lava golem's cracks (#1611), and a hit spending one it swallowed: the heave's sparks, smaller, and a small warm flash. */
export const GOLEM_FEED_DEATH_STYLE: DeathStyle = { ...LAVA_BURST_DEATH_STYLE, scale: 1.6, flash: 2.5, flashColor: '#ffb060' }

/** A Medusa snake: a sparkle in a puff of chalk, a few green and gold scales; nothing falls (a toy, never graphic). */
export const MEDUSA_SNAKE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 26, colors: ['#ffffff', '#efeee8', '#dcdad2'], glow: 1.2, speed: [12, 60], up: 15, drag: 2.6, gravity: 6, size: 6, hold: 0.5 }),
    layer({ shape: 'confetti', count: 12, colors: ['#2fb36a', '#7cc63a', '#ffc845'], glow: 1.5, speed: [30, 80], up: 25, drag: 2.8, gravity: 30, size: 3.5, spin: 8, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#ffffff', '#ffe27a'], glow: 4, speed: [60, 150], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.9, scale: 2, lift: 0, flash: 4, flashColor: '#fff2c0', sound: 'chalk',
}

/** The Medusa laughing back into the star: a big chalk cloud with gold glints, a few at once over her. */
export const MEDUSA_CHALK_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 34, colors: ['#ffffff', '#f3f1ea', '#dedbd2'], glow: 1.15, speed: [15, 75], up: 30, drag: 2, gravity: 8, size: 8, hold: 0.5 }),
    layer({ shape: 'spark', count: 14, colors: ['#ffd23f', '#ffffff', '#c46bff'], glow: 4, speed: [50, 140], drag: 2.5, size: 2.2 }),
  ],
  lifetime: 2.2, scale: 3.5, lift: 0, flash: 6, flashColor: '#ffe9a0', sound: 'chalk',
}

/** A shot-out Helicopter part: the hover drone's spray of cyan sparks and gunmetal chunks, at the boss's size. */
export const HELI_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 34, colors: ['#2ee8ff', '#9af4ff', '#ffffff'], glow: 4, speed: [50, 160], up: 20, drag: 2.4, gravity: 50, size: 2.2, hold: 0.1 }),
    layer({ shape: 'chunk', count: 10, colors: ['#262b38', '#3c4354', '#1a1d26'], speed: [30, 85], up: 40, drag: 0.6, gravity: 160, size: 5, spin: 9, hold: 0.7 }),
    layer({ shape: 'spark', count: 10, colors: ['#ff2fb0', '#ffb020'], glow: 3, speed: [40, 110], drag: 3, size: 1.8 }),
  ],
  lifetime: 1.6, scale: 2.4, lift: 0, flash: 6, flashColor: '#2ee8ff', sound: 'snap',
}

/** The Helicopter's smoke trail as it spins down: a dark puff off its tail every `HELI_FALL.smokeEvery` s, rising. */
export const HELI_SMOKE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 22, colors: ['#2a2c33', '#3a3d46', '#4a4e58'], glow: 0.6, speed: [5, 30], drag: 2, gravity: -12, size: 9, hold: 0.5 }),
    layer({ shape: 'spark', count: 6, colors: ['#ffb020', '#ff6a10'], glow: 3, speed: [20, 70], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.2, scale: 2.5, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'snap',
}

/** Ring the Bell's shells left unlit (#1368): the bell not rung, each fizzles on the battery in a grey puff and a few sparks. */
export const SHELL_FIZZLE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 14, colors: ['#8a8d96', '#a4a7ae', '#6c6f78'], glow: 0.4, speed: [5, 25], drag: 2, gravity: -10, size: 7, hold: 0.4 }),
    layer({ shape: 'spark', count: 5, colors: ['#ffb020', '#ff6a10'], glow: 2, speed: [15, 45], drag: 3, size: 1.4 }),
  ],
  lifetime: 1, scale: 2, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'snap',
}

/** The Helicopter hitting the street: a fountain of sparks and the last of its chunks. */
export const HELI_CRASH_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 40, colors: ['#ffb020', '#ffffff', '#2ee8ff', '#ff2fb0'], glow: 4, speed: [60, 200], up: 140, drag: 1.4, gravity: 220, size: 2.6, hold: 0.2 }),
    layer({ shape: 'chunk', count: 12, colors: ['#262b38', '#3c4354', '#1a1d26'], speed: [40, 110], up: 90, drag: 0.6, gravity: 200, size: 6, spin: 9, hold: 0.7 }),
  ],
  lifetime: 1.8, scale: 3, lift: 0, flash: 8, flashColor: '#ffb020', sound: 'crunch',
}

/** A shot-out Storm Roc gem: it shatters in cyan-white sparks and sheds indigo feathers. */
export const ROC_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 26, colors: ['#dff8ff', '#7fe0ff', '#ffffff'], glow: 4, speed: [60, 180], up: 20, drag: 2.4, gravity: 40, size: 2.4, hold: 0.1 }),
    layer({ shape: 'feather', count: 16, colors: ['#2a2a5a', '#3d3d7c', '#f6e7b0'], glow: 1, speed: [25, 80], up: 20, drag: 3, gravity: 14, size: 12, spin: 7, hold: 0.6 }),
  ],
  lifetime: 1.8, scale: 2.4, lift: 0, flash: 6, flashColor: '#dff8ff', sound: 'shatter',
}

/** A shot ball lightning: it bursts in a crackle of sparks. */
export const ROC_BOLT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 30, colors: ['#dff8ff', '#7fe0ff', '#ffffff'], glow: 4, speed: [50, 160], drag: 2.8, size: 2, hold: 0.05 }),
  ],
  lifetime: 1, scale: 1.6, lift: 0, flash: 6, flashColor: '#bfefff', sound: 'snap',
}

/** The Storm Roc's defeat: a thunderclap off its body, its feathers and sparks flying. */
export const ROC_THUNDER_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'feather', count: 26, colors: ['#2a2a5a', '#1c1c40', '#3d3d7c', '#f6e7b0'], glow: 1, speed: [40, 140], up: 40, drag: 2.6, gravity: 18, size: 16, spin: 7, hold: 0.7 }),
    layer({ shape: 'spark', count: 22, colors: ['#ffffff', '#dff8ff', '#e8b23a'], glow: 4, speed: [80, 240], drag: 2, size: 2.8, hold: 0.1 }),
  ],
  lifetime: 2.4, scale: 3.2, lift: 0, flash: 10, flashColor: '#eaf8ff', sound: 'crunch',
}

/** The Storm Roc falling through the cloud sea: a puff of cloud where it goes under. */
export const ROC_CLOUD_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 30, colors: ['#fff0e2', '#f3c9b4', '#b9b4d6'], glow: 0.9, speed: [15, 70], up: 40, drag: 2, gravity: -6, size: 12, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#dff8ff', '#ffffff'], glow: 3, speed: [30, 90], drag: 3, size: 2 }),
  ],
  lifetime: 2, scale: 3.5, lift: 0, flash: 4, flashColor: '#dff8ff', sound: 'flutter',
}

const GUARDIAN_STONE = ['#6f7a62', '#5e6853', '#8c876f', '#56702f']
const STONE_CHUNKS = (count: number, size: number) =>
  layer({ shape: 'chunk', count, colors: GUARDIAN_STONE, speed: [30, 85], up: 60, drag: 0.4, gravity: 150, size, spin: 4, hold: 0.75 })
const STONE_DUST = (count: number, size: number) =>
  layer({ shape: 'mote', count, colors: ['#b8b394', '#a39f84', '#8c876f', '#c9c3a6'], glow: 0.8, speed: [10, 60], up: 20, drag: 1.8, gravity: -6, size, hold: 0.5 })

/** A Temple Guardian glyph shot out: gold sparks off a crack of stone. */
export const GUARDIAN_PART_DEATH_STYLE: DeathStyle = {
  layers: [STONE_CHUNKS(8, 8), layer({ shape: 'spark', count: 36, colors: ['#ffc83a', '#fff0a8', '#ffb020'], glow: 3.5, speed: [40, 140], up: 40, drag: 1.6, gravity: 90, size: 2.6, hold: 0.2 })],
  lifetime: 1.8, scale: 3.4, lift: 0, flash: 8, flashColor: '#ffc83a', sound: 'crunch',
}

/** The guardian crumbling: blocks and moss tumbling off it in a puff of stone dust. */
export const GUARDIAN_BREAK_DEATH_STYLE: DeathStyle = {
  layers: [STONE_CHUNKS(12, 11), STONE_DUST(40, 9)],
  lifetime: 2.6, scale: 6, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

/** Its tell, and each slam: dust shaken loose, raining down. */
export const GUARDIAN_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 36, colors: ['#b8b394', '#a39f84', '#c9c3a6'], glow: 0.8, speed: [5, 40], drag: 1.5, gravity: 60, size: 8, hold: 0.4 }),
    layer({ shape: 'chunk', count: 5, colors: GUARDIAN_STONE, speed: [10, 40], drag: 0.3, gravity: 200, size: 5, spin: 5, hold: 0.7 }),
  ],
  lifetime: 1.8, scale: 3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

/** The dust cloud its fall throws over the ride: big slow motes, no flash. */
export const GUARDIAN_DUST_CLOUD_DEATH_STYLE: DeathStyle = {
  layers: [STONE_DUST(48, 14)],
  lifetime: 3, scale: 5, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'hiss',
}

/** A hurled block shot: it bursts into stones and dust. */
export const RUBBLE_DEATH_STYLE: DeathStyle = {
  layers: [STONE_CHUNKS(9, 6), STONE_DUST(24, 5)],
  lifetime: 1.5, scale: 1.6, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

const WYRM_BASALT = ['#2a2630', '#3a3340', '#4a3a34', '#24202a']
const WYRM_CRYSTAL = ['#5ff6ff', '#b07bff', '#d8f4ff', '#8fe9ff']

/** A Mine Wyrm back crystal shot out: cyan and violet shards in a burst of crystal light. */
export const WYRM_CRYSTAL_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: WYRM_CRYSTAL, glow: 2.5, speed: [40, 120], up: 50, drag: 0.6, gravity: 140, size: 6, spin: 6, hold: 0.6 }),
    layer({ shape: 'spark', count: 36, colors: WYRM_CRYSTAL, glow: 3.5, speed: [50, 160], up: 30, drag: 1.6, gravity: 60, size: 2.6, hold: 0.2 }),
  ],
  lifetime: 1.8, scale: 3.4, lift: 0, flash: 8, flashColor: '#8fe9ff', sound: 'crunch',
}

/** It bursting out of the rock, each dive and each strike's bite: basalt and grit thrown up in dust. */
export const WYRM_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: WYRM_BASALT, speed: [30, 90], up: 70, drag: 0.4, gravity: 160, size: 9, spin: 4, hold: 0.75 }),
    layer({ shape: 'mote', count: 36, colors: ['#6a5f66', '#7d7076', '#544a50'], glow: 0.6, speed: [10, 55], up: 20, drag: 1.8, gravity: -4, size: 10, hold: 0.5 }),
  ],
  lifetime: 2.2, scale: 4.5, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

/** A falling rock shot: it bursts into basalt and grit. */
export const WYRM_ROCK_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 9, colors: WYRM_BASALT, speed: [30, 85], up: 50, drag: 0.4, gravity: 150, size: 6, spin: 4, hold: 0.75 }),
    layer({ shape: 'mote', count: 20, colors: ['#6a5f66', '#7d7076'], glow: 0.6, speed: [10, 50], up: 15, drag: 1.8, gravity: -4, size: 5, hold: 0.5 }),
  ],
  lifetime: 1.5, scale: 1.6, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

export const DEATH_STYLES: Record<EnemyType, DeathStyle> = {
  balloon: {
    layers: BALLOON_POP(BALLOON_CONFETTI, ['#ffffff']),
    lifetime: 1.8, scale: 1, lift: 0, flash: 3, flashColor: '#ffffff', sound: 'pop',
  },
  crow: {
    layers: [
      layer({ shape: 'feather', count: 30, colors: ['#15151c', '#272a3a', '#3c3446'], glow: 1, speed: [25, 80], up: 10, drag: 3.2, gravity: 14, size: 7, spin: 7, hold: 0.65 }),
      layer({ shape: 'mote', count: 8, colors: ['#8a8590'], glow: 1, speed: [10, 40], drag: 3, gravity: -4, size: 2.5, hold: 0.1 }),
    ],
    lifetime: 2, scale: 1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'flutter',
  },
  // A thundercloud burst (#1173): a puff of white vapour, yellow sparks crackling out of it and a few grey wisps.
  stormPuff: {
    layers: [
      layer({ shape: 'mote', count: 26, colors: ['#ffffff', '#eef0f8', '#d8dbe8'], glow: 1.15, speed: [15, 65], up: 10, drag: 2.6, gravity: -4, size: 7, hold: 0.5 }),
      layer({ shape: 'spark', count: 14, colors: ['#ffd23a', '#fff4b0'], glow: 3, speed: [70, 140], drag: 3.5, size: 1.6 }),
      layer({ shape: 'mote', count: 6, colors: ['#5a5f7a', '#40435a'], glow: 1, speed: [10, 40], up: 6, drag: 2, gravity: -2, size: 6, hold: 0.4 }),
    ],
    lifetime: 1.9, scale: 1.3, lift: 0, flash: 6, flashColor: '#ffe27a', sound: 'zap',
  },
  toucan: {
    layers: [
      layer({ shape: 'feather', count: 24, colors: ['#141216', '#26222c', '#f7d43a'], glow: 1, speed: [25, 80], up: 10, drag: 3.2, gravity: 14, size: 7, spin: 7, hold: 0.65 }),
      layer({ shape: 'chunk', count: 6, colors: ['#ff8a1c', '#d42e2a'], speed: [30, 70], up: 30, drag: 0.8, gravity: 120, size: 4, spin: 9, hold: 0.5 }),
    ],
    lifetime: 2, scale: 1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'flutter',
  },
  // Shredded leaves (#1179): green blades and pink-red scraps of its mouth, a few white teeth.
  snapjaw: {
    layers: [
      layer({ shape: 'feather', count: 26, colors: ['#2f6a22', '#4f8f2e', '#9ccc3a'], glow: 1, speed: [25, 85], up: 25, drag: 3, gravity: 18, size: 7, spin: 8, hold: 0.65 }),
      layer({ shape: 'confetti', count: 12, colors: ['#e8325a', '#c4224a'], glow: 1.3, speed: [30, 80], up: 30, drag: 2.6, gravity: 40, size: 4, spin: 9, hold: 0.55 }),
      layer({ shape: 'chunk', count: 5, colors: ['#f6f2e4'], speed: [30, 70], up: 30, drag: 0.8, gravity: 120, size: 2.5, spin: 9, hold: 0.5 }),
    ],
    lifetime: 2, scale: 1.2, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'snap',
  },
  // A puff of the temple's dust and its legs flung off (#1195): grey-tan motes, its black legs and orange knees.
  templeSpider: {
    layers: [
      layer({ shape: 'mote', count: 16, colors: ['#a59c80', '#8c876f', '#c4bca0'], glow: 0.8, speed: [15, 50], up: 15, drag: 3, gravity: 6, size: 9, hold: 0.7 }),
      layer({ shape: 'chunk', count: 12, colors: ['#16141a', '#16141a', '#ff7a1a'], speed: [40, 95], up: 35, drag: 0.9, gravity: 110, size: 3, spin: 12, hold: 0.55 }),
    ],
    lifetime: 1.8, scale: 1.1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'snap',
  },
  skua: {
    layers: [
      layer({ shape: 'feather', count: 28, colors: ['#4a3122', '#2c1c13', '#f2ead8'], glow: 1, speed: [25, 80], up: 10, drag: 3.2, gravity: 14, size: 7, spin: 7, hold: 0.65 }),
      layer({ shape: 'mote', count: 8, colors: ['#bfb4a4'], glow: 1, speed: [10, 40], drag: 3, gravity: -4, size: 2.5, hold: 0.1 }),
    ],
    lifetime: 2, scale: 1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'flutter',
  },
  scorpion: {
    layers: [
      layer({ shape: 'chunk', count: 10, colors: ['#3a2416', '#7a4a22', '#c08a3a'], speed: [30, 80], up: 45, drag: 0.6, gravity: 160, size: 5, spin: 10, hold: 0.7 }),
      layer({ shape: 'mote', count: 26, colors: ['#e2c58f', '#c9a46a'], glow: 1.2, speed: [10, 55], up: 10, drag: 2.5, gravity: -3, size: 4, hold: 0.15 }),
    ],
    lifetime: 1.6, scale: 1, lift: 4, flash: 2, flashColor: '#ffc070', sound: 'crunch',
  },
  shark: {
    layers: [
      layer({ shape: 'drop', count: 36, colors: ['#ffffff', '#bff4ff', '#6fd8f0'], glow: 1.8, speed: [15, 60], up: 85, drag: 0.5, gravity: 150, size: 4, hold: 0.6 }),
      layer({ shape: 'mote', count: 12, colors: ['#e8fbff'], glow: 1.4, speed: [20, 50], drag: 3, size: 6, hold: 0.3 }),
    ],
    lifetime: 1.6, scale: 1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'splash',
  },
  jellyfish: {
    layers: [
      layer({ shape: 'mote', count: 42, colors: ['#ff7ae0', '#b47cff', '#7af0ff'], glow: 3, speed: [8, 45], drag: 1.6, gravity: -14, size: 3.2, hold: 0.35 }),
    ],
    lifetime: 2.2, scale: 1, lift: 0, flash: 4, flashColor: '#d58cff', sound: 'hiss',
  },
  flyingFish: {
    layers: [
      layer({ shape: 'drop', count: 24, colors: ['#ffffff', '#bff4ff'], glow: 1.8, speed: [15, 50], up: 60, drag: 0.5, gravity: 140, size: 3.5, hold: 0.6 }),
      layer({ shape: 'confetti', count: 12, colors: ['#d8e6f0', '#8fb6d0'], glow: 1.5, speed: [30, 70], drag: 2.5, gravity: 40, size: 3.5, spin: 12, hold: 0.5 }),
    ],
    lifetime: 1.4, scale: 1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'splash',
  },
  snowman: { layers: SNOW_CRUMBLE('#cfe0f4'), lifetime: 1.8, scale: 2, lift: 40, flash: 0, flashColor: '#ffffff', sound: 'crunch' },
  snowmanScout: { layers: SNOW_CRUMBLE('#8fd6ff'), lifetime: 1.6, scale: 1.5, lift: 28, flash: 0, flashColor: '#ffffff', sound: 'crunch' },
  snowmanBrute: { layers: SNOW_CRUMBLE('#a8b8cc'), lifetime: 2, scale: 2.6, lift: 55, flash: 0, flashColor: '#ffffff', sound: 'crunch' },
  emberWisp: {
    layers: [
      layer({ shape: 'spark', count: 44, colors: ['#ffd24a', '#ff8a1e', '#ff4a10'], glow: 4, speed: [40, 150], up: 30, drag: 2, gravity: 60, size: 2.4, hold: 0.1 }),
    ],
    lifetime: 1.2, scale: 1, lift: 0, flash: 6, flashColor: '#ff9a30', sound: 'hiss',
  },
  fireImp: {
    layers: [
      layer({ shape: 'spark', count: 36, colors: ['#ff3a1a', '#ff7a1a', '#ffd04a'], glow: 3.5, speed: [30, 130], up: 20, drag: 2.2, gravity: 40, size: 2.6, hold: 0.1 }),
      layer({ shape: 'mote', count: 10, colors: ['#2a1a18', '#3e2a24'], glow: 1, speed: [10, 40], drag: 2, gravity: -20, size: 5, hold: 0.3 }),
    ],
    lifetime: 1.4, scale: 1.2, lift: 6, flash: 7, flashColor: '#ff5a20', sound: 'hiss',
  },
  lavaGolem: {
    layers: [LAVA_CHUNKS(5), LAVA_SPARKS(38)],
    lifetime: 1.8, scale: 2.4, lift: 100, flash: 8, flashColor: '#ff6a20', sound: 'crunch',
  },
  infernalDrake: {
    layers: [
      layer({ ...FIRE, count: 26, colors: ['#ff3a10', '#ff9a20'] }),
      layer({ shape: 'chunk', count: 4, colors: ['#3a0e0a', '#5a1a10'], speed: [15, 45], drag: 0.3, gravity: 120, size: 6, spin: 5, hold: 0.8 }),
      layer({ shape: 'mote', count: 18, colors: ['#262222', '#3a3434'], glow: 1, speed: [10, 40], drag: 1.2, gravity: -22, size: 5, hold: 0.4 }),
    ],
    lifetime: 2.2, scale: 2.5, lift: 0, flash: 9, flashColor: '#ff6a20', sound: 'hiss',
  },
  // A chalk puff (#453): no lit chunks, nothing falls off the wall.
  climber: {
    layers: [
      layer({ shape: 'mote', count: 38, colors: ['#ffffff', '#efeee8', '#dcdad2'], glow: 1.15, speed: [12, 60], up: 12, drag: 2.6, gravity: 6, size: 6, hold: 0.5 }),
      layer({ shape: 'confetti', count: 8, colors: ['#ff7a1a', '#19c8e0'], glow: 1.4, speed: [30, 70], up: 20, drag: 2.8, gravity: 30, size: 3, spin: 8, hold: 0.5 }),
    ],
    lifetime: 2, scale: 1.4, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'chalk',
  },
  // A toy pop (#515): a soft grey puff and a few tufts of fur, nothing graphic.
  rat: {
    layers: [
      layer({ shape: 'mote', count: 24, colors: ['#e6e0d8', '#c8c0b6'], glow: 1.1, speed: [15, 55], up: 15, drag: 2.8, gravity: 4, size: 5, hold: 0.4 }),
      layer({ shape: 'feather', count: 12, colors: ['#6b6058', '#8a7e74', '#a39589'], glow: 1, speed: [25, 70], up: 30, drag: 3, gravity: 30, size: 4, spin: 8, hold: 0.6 }),
      layer({ shape: 'spark', count: 6, colors: ['#ffffff'], glow: 3, speed: [60, 110], drag: 4, size: 1.4 }),
    ],
    lifetime: 1.6, scale: 1, lift: 8, flash: 0, flashColor: '#ffffff', sound: 'squeak',
  },
  // The climber's chalk-puff family, greyer and fuller: dust and chalk, a few drifting fluff tufts.
  dustBunny: {
    layers: [
      layer({ shape: 'mote', count: 36, colors: [DUST_LIGHT, DUST_GREY, DUST_CHALK], glow: 1.1, speed: [12, 55], up: 8, drag: 2.4, gravity: 3, size: 7, hold: 0.5 }),
      layer({ shape: 'feather', count: 8, colors: [DUST_DARK, DUST_GREY], glow: 1, speed: [20, 50], up: 20, drag: 3, gravity: 12, size: 4, spin: 6, hold: 0.6 }),
    ],
    lifetime: 2.2, scale: 1.3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'chalk',
  },
  // A pop of its wings (#516): spotted beige flakes and red ones, black specks, and a red flash.
  lanternfly: {
    layers: [
      layer({ shape: 'confetti', count: 14, colors: ['#c9b8a0', '#b3a288', '#7d756a'], glow: 1.1, speed: [30, 80], up: 20, drag: 2.6, gravity: 40, size: 4, spin: 9, hold: 0.6 }),
      layer({ shape: 'confetti', count: 10, colors: ['#d8282a', '#f03a2a', '#f2efe6'], glow: 1.5, speed: [35, 90], up: 25, drag: 2.6, gravity: 40, size: 3.5, spin: 10, hold: 0.6 }),
      layer({ shape: 'mote', count: 10, colors: ['#141212', '#2a2522'], glow: 1, speed: [20, 60], drag: 3, gravity: 20, size: 2.5, hold: 0.4 }),
      layer({ shape: 'spark', count: 8, colors: ['#ff5a4a'], glow: 3, speed: [60, 120], drag: 4, size: 1.4 }),
    ],
    lifetime: 1.7, scale: 1, lift: 0, flash: 5, flashColor: '#ff3a2a', sound: 'snap',
  },
  // A short-out: cyan sparks, a magenta spit off its tail light and dark gunmetal chunks falling.
  hoverDrone: {
    layers: [
      layer({ shape: 'spark', count: 34, colors: ['#2ee8ff', '#9af4ff', '#ffffff'], glow: 4, speed: [50, 160], up: 20, drag: 2.4, gravity: 50, size: 2.2, hold: 0.1 }),
      layer({ shape: 'chunk', count: 9, colors: ['#2a2e3a', '#3c4354', '#1a1d26'], speed: [30, 85], up: 40, drag: 0.6, gravity: 160, size: 5, spin: 9, hold: 0.7 }),
      layer({ shape: 'spark', count: 6, colors: ['#ff2fb0'], glow: 3, speed: [40, 100], drag: 3, size: 1.6 }),
    ],
    lifetime: 1.5, scale: 1, lift: 0, flash: 6, flashColor: '#2ee8ff', sound: 'snap',
  },
  // A sign shatter (#963): magenta shards of its lit face and dark frame chunks falling.
  billboardBot: {
    layers: [
      layer({ shape: 'confetti', count: 22, colors: ['#ff2fb0', '#ff7ad2', '#ffd0ef'], glow: 2.4, speed: [50, 140], up: 30, drag: 2, gravity: 120, size: 4.5, spin: 12, hold: 0.5 }),
      layer({ shape: 'chunk', count: 8, colors: ['#2a2e3a', '#3c4354', '#14161e'], speed: [25, 70], up: 30, drag: 0.6, gravity: 170, size: 5.5, spin: 8, hold: 0.7 }),
    ],
    lifetime: 1.6, scale: 1, lift: 0, flash: 6, flashColor: '#ff2fb0', sound: 'shatter',
  },
  // A kite torn apart (#1172): red and yellow sail scraps fluttering down, the spars and the raider's coat falling.
  kiteRaider: {
    layers: [
      layer({ shape: 'confetti', count: 26, colors: ['#d8262c', '#ffe08a', '#ff5a4a'], glow: 1, speed: [30, 100], up: 20, drag: 2.8, gravity: 30, size: 6, spin: 9, hold: 0.6 }),
      layer({ shape: 'chunk', count: 7, colors: ['#3a2418', '#1d2850'], speed: [25, 70], up: 30, drag: 0.6, gravity: 150, size: 5, spin: 8, hold: 0.7 }),
    ],
    lifetime: 2, scale: 1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'flutter',
  },
  // A bat burst (#1184): red embers from its eyes and wing bones, dark wing scraps fluttering down.
  bat: {
    layers: [
      layer({ shape: 'spark', count: 16, colors: ['#ff2a2a', '#ff6a4a', '#ffb0a0'], glow: 2.2, speed: [60, 150], up: 20, drag: 2.4, gravity: 40, size: 2.4, hold: 0.4 }),
      layer({ shape: 'confetti', count: 14, colors: ['#2c1430', '#4a2244'], glow: 0, speed: [25, 80], up: 15, drag: 2.8, gravity: 40, size: 6, spin: 9, hold: 0.6 }),
    ],
    lifetime: 1.6, scale: 1, lift: 0, flash: 4, flashColor: '#ff3a2a', sound: 'flutter',
  },
  // A ghost lantern snuffed out (#1338): its cold green flame rising away as a wisp, glass shards and dark iron falling.
  ghostLantern: {
    layers: [
      layer({ shape: 'mote', count: 18, colors: ['#7dffb0', '#b8ffd8', '#4fc888'], glow: 2, speed: [10, 45], up: 25, drag: 2, gravity: -45, size: 5, hold: 0.4 }),
      layer({ shape: 'spark', count: 10, colors: ['#7dffb0', '#e0fff0'], glow: 2.6, speed: [50, 120], drag: 3, size: 1.8, hold: 0.1 }),
      layer({ shape: 'chunk', count: 7, colors: ['#2a2e2c', '#3c4440', '#9fe8c0'], speed: [25, 70], up: 20, drag: 0.6, gravity: 160, size: 4.5, spin: 8, hold: 0.6 }),
    ],
    lifetime: 1.8, scale: 1, lift: 0, flash: 4, flashColor: '#7dffb0', sound: 'hiss',
  },
  // A skeleton miner shot (#1339): its bones scatter, rib and skull chunks tumbling down, rock dust off the cart, a
  // spark or two off the headlamp (its flame lifts out as a ghost lantern, `SkeletonMiner.tsx`).
  skeletonMiner: {
    layers: [
      layer({ shape: 'chunk', count: 8, colors: ['#e8e0cc', '#d8ccb0', '#f4eee0'], speed: [40, 110], up: 45, drag: 0.5, gravity: 170, size: 4.5, spin: 10, hold: 0.8 }),
      layer({ shape: 'chunk', count: 4, colors: ['#4a3a2c', '#2a2624'], speed: [30, 80], up: 35, drag: 0.6, gravity: 170, size: 5, spin: 7, hold: 0.6 }),
      layer({ shape: 'mote', count: 12, colors: ['#8a7a6a', '#5a4a40'], glow: 0, speed: [15, 45], up: 10, drag: 2.5, gravity: -10, size: 7, hold: 0.5 }),
      layer({ shape: 'spark', count: 8, colors: ['#ffd84a', '#fff0b0'], glow: 2.4, speed: [50, 120], drag: 3, size: 1.8, hold: 0.1 }),
    ],
    lifetime: 1.8, scale: 1, lift: 0, flash: 3, flashColor: '#ffd84a', sound: 'crunch',
  },
}

/** Particles a style puts in each of the pool's two meshes. */
export function styleCounts(style: DeathStyle): { glow: number; chunks: number } {
  let glow = 0
  let chunks = 0
  for (const l of style.layers) {
    if (isChunk(l)) chunks += l.count
    else glow += l.count
  }
  return { glow, chunks }
}
