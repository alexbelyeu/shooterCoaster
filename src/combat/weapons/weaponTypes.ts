/** The gun's types and the timed pickup state (#185); pure, so keep React / three / store imports out. */

export type SharedGunId = 'spread' | 'rapid' | 'piercing'
/** One world's own prize gun (#2411), named by its `World.gun`. */
export type WorldGunId =
  | 'confetti' | 'sidewinder' | 'harpoon' | 'snowball' | 'wildfire' | 'chalkLine' | 'liveWire' | 'twinFang' | 'skyrocket' | 'canary'
export type PickupWeaponId = SharedGunId | WorldGunId
export type WeaponId = 'blaster' | PickupWeaponId

/**
 * What a world's gun does past the target its bullet meets (#2411). A `line` goes on through everything (`pierce`), taking
 * one boss weak point at most. The others also hit up to `targets` more, each within `reach` (half screen heights, edge to
 * edge): a `burst` measures from the first target, a `chain` from the last one it jumped to; a `row` is a burst that takes only
 * what is level with the first target, a `column` only what is above or below it (`splash.hot.ts`).
 */
export interface Shot {
  kind: 'line' | 'burst' | 'chain' | 'row' | 'column'
  reach?: number
  targets?: number
  /** An ice statue (Flash Freeze) is one more target on its way: it shatters and the shot goes on. */
  ice?: true
}

export interface WeaponType {
  id: WeaponId
  label: string
  /** Also the held-trigger cadence. */
  fireIntervalMs: number
  /** Bullets per pull, fanned horizontally `angleDeg` apart. */
  spread: { count: number; angleDeg: number }
  /** Distinct targets one bullet can hit before it stops. */
  pierce: number
  /** Multiplier on an enemy's hit radius; a boss's weak point, a bystander or a pickup keeps its own. */
  hitWidth?: number
  shot?: Shot
  /** Whose fire sound it plays; `prize`: the world's prize gun's (#2426). */
  sound: 'blaster' | SharedGunId | 'prize'
  /** Game seconds. */
  duration: number
  /** Linear RGB 0–1. */
  tracerColor: readonly [number, number, number]
  muzzleColor: readonly [number, number, number]
  tracerWidth: number
  /** The pickup and its HUD badge. */
  uiColor: string
  /** The badge's stroked path, in a 24 × 24 box. */
  icon?: string
}

export const PICKUP_DURATION_S = 10
/** The most targets a bullet remembers, so the most it hits: more than any wave lines up. */
export const MAX_PIERCE = 16

/** A world's gun is here once its world has loaded (`worldGun.ts`). */
export const WEAPONS = {
  blaster: {
    id: 'blaster', label: 'Blaster', fireIntervalMs: 60, spread: { count: 1, angleDeg: 0 }, pierce: 1, duration: 0, sound: 'blaster',
    tracerColor: [1, 0.55, 0.15], muzzleColor: [1, 0.55, 0.15], tracerWidth: 1, uiColor: '#ff9a3c',
  },
  spread: {
    id: 'spread', label: 'Spread', fireIntervalMs: 60, spread: { count: 3, angleDeg: 4 }, pierce: 1, sound: 'spread',
    duration: PICKUP_DURATION_S, tracerColor: [1, 0.78, 0.1], muzzleColor: [1, 0.7, 0.05], tracerWidth: 1.2,
    uiColor: '#ffc21f', icon: 'M12 20V5M12 20 5 7M12 20l7-13',
  },
  rapid: {
    id: 'rapid', label: 'Rapid', fireIntervalMs: 30, spread: { count: 1, angleDeg: 0 }, pierce: 1, sound: 'rapid',
    duration: PICKUP_DURATION_S, tracerColor: [0.15, 0.85, 1], muzzleColor: [0.2, 0.75, 1], tracerWidth: 0.8,
    uiColor: '#3ee3ff', icon: 'M6 18l6-6-6-6M12 18l6-6-6-6',
  },
  piercing: {
    id: 'piercing', label: 'Piercing', fireIntervalMs: 60, spread: { count: 1, angleDeg: 0 }, pierce: 3, sound: 'piercing',
    duration: PICKUP_DURATION_S, tracerColor: [1, 0.25, 0.85], muzzleColor: [1, 0.3, 0.9], tracerWidth: 1.8,
    uiColor: '#ff52dc', icon: 'M5.8 12a3.2 3.2 0 1 0 6.4 0 3.2 3.2 0 1 0-6.4 0M12.8 12a3.2 3.2 0 1 0 6.4 0 3.2 3.2 0 1 0-6.4 0M2 12h20l-3.5-3.5M22 12l-3.5 3.5',
  },
} as unknown as Record<WeaponId, WeaponType>

export const PICKUP_WEAPONS: readonly SharedGunId[] = ['spread', 'rapid', 'piercing']

/** The run's pickup: `until` is game time (`core/gameClock.ts`), so a pause holds it; `Infinity` for a daily's house gun (#2417). */
export interface WeaponState {
  id: PickupWeaponId | null
  until: number
}

export const NO_PICKUP: WeaponState = { id: null, until: 0 }

/** A new pickup replaces (or refreshes) the current one. */
export function applyPickup(id: PickupWeaponId, now: number): WeaponState {
  return { id, until: now + WEAPONS[id].duration }
}

export function activeWeapon(state: WeaponState, now: number): WeaponType {
  return state.id !== null && now < state.until ? WEAPONS[state.id] : WEAPONS.blaster
}

export function pickupRemaining(state: WeaponState, now: number): number {
  if (state.id === null) return 0
  return Math.min(1, Math.max(0, (state.until - now) / WEAPONS[state.id].duration))
}

/** Radians off the aim, one per bullet. */
export function fanAngles(weapon: WeaponType, out: number[]): number[] {
  const { count, angleDeg } = weapon.spread
  out.length = count
  for (let i = 0; i < count; i++) out[i] = ((i - (count - 1) / 2) * angleDeg * Math.PI) / 180
  return out
}
