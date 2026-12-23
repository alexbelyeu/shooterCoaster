/** The gun's types and the timed pickup state (#185); pure, so keep React / three / store imports out. */

export type SharedGunId = 'spread' | 'rapid' | 'piercing'
/** One world's own prize gun (#2411), named by its `World.gun`. */
export type WorldGunId = 'confetti' | 'harpoon' | 'liveWire'
export type PickupWeaponId = SharedGunId | WorldGunId
export type WeaponId = 'blaster' | PickupWeaponId

/**
 * What a world's gun does past the target its bullet meets (#2411). A `line` goes on through everything (`pierce`), taking
 * one boss weak point at most. The others also hit up to `targets` more, each within `reach` (half screen heights, edge to
 * edge): a `burst` measures from the first target, a `chain` from the last one it jumped to (`splash.hot.ts`).
 */
export type Shot = ({ kind: 'line' } | { kind: 'burst' | 'chain'; reach: number; targets: number }) & {
  /** The link drawn between two targets it takes (`ShotLinks.tsx`), as shares of its length: how far it bows up, and how ragged it is. */
  bow: number
  jag: number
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
  /** Whose fire sound it plays. */
  sound: 'blaster' | SharedGunId
  /** Game seconds. */
  duration: number
  /** Linear RGB 0–1. */
  tracerColor: readonly [number, number, number]
  muzzleColor: readonly [number, number, number]
  tracerWidth: number
  /** The pickup and its HUD badge. */
  uiColor: string
}

export const PICKUP_DURATION_S = 10
/** More than any wave lines up. */
const LINE_PIERCE = 16

export const WEAPONS: Record<WeaponId, WeaponType> = {
  blaster: {
    id: 'blaster', label: 'Blaster', fireIntervalMs: 60, spread: { count: 1, angleDeg: 0 }, pierce: 1, duration: 0, sound: 'blaster',
    tracerColor: [1, 0.55, 0.15], muzzleColor: [1, 0.55, 0.15], tracerWidth: 1, uiColor: '#ff9a3c',
  },
  spread: {
    id: 'spread', label: 'Spread', fireIntervalMs: 60, spread: { count: 3, angleDeg: 4 }, pierce: 1, sound: 'spread',
    duration: PICKUP_DURATION_S, tracerColor: [1, 0.78, 0.1], muzzleColor: [1, 0.7, 0.05], tracerWidth: 1.2,
    uiColor: '#ffc21f',
  },
  rapid: {
    id: 'rapid', label: 'Rapid', fireIntervalMs: 30, spread: { count: 1, angleDeg: 0 }, pierce: 1, sound: 'rapid',
    duration: PICKUP_DURATION_S, tracerColor: [0.15, 0.85, 1], muzzleColor: [0.2, 0.75, 1], tracerWidth: 0.8,
    uiColor: '#3ee3ff',
  },
  piercing: {
    id: 'piercing', label: 'Piercing', fireIntervalMs: 60, spread: { count: 1, angleDeg: 0 }, pierce: 3, sound: 'piercing',
    duration: PICKUP_DURATION_S, tracerColor: [1, 0.25, 0.85], muzzleColor: [1, 0.3, 0.9], tracerWidth: 1.8,
    uiColor: '#ff52dc',
  },
  confetti: {
    id: 'confetti', label: 'Confetti', fireIntervalMs: 60, spread: { count: 1, angleDeg: 0 }, pierce: 1, sound: 'piercing',
    shot: { kind: 'burst', reach: 0.3, targets: 5, bow: 0.25, jag: 0.05 },
    duration: PICKUP_DURATION_S, tracerColor: [1, 0.9, 0.7], muzzleColor: [1, 0.35, 0.25], tracerWidth: 2.4,
    uiColor: '#ff4a3d',
  },
  harpoon: {
    id: 'harpoon', label: 'Harpoon', fireIntervalMs: 60, spread: { count: 1, angleDeg: 0 }, pierce: LINE_PIERCE, sound: 'piercing',
    hitWidth: 2.2, shot: { kind: 'line', bow: 0, jag: 0 },
    duration: PICKUP_DURATION_S, tracerColor: [0.75, 1, 0.9], muzzleColor: [0.3, 1, 0.65], tracerWidth: 3.2,
    uiColor: '#35f29a',
  },
  liveWire: {
    id: 'liveWire', label: 'Live Wire', fireIntervalMs: 60, spread: { count: 1, angleDeg: 0 }, pierce: 1, sound: 'piercing',
    shot: { kind: 'chain', reach: 0.9, targets: 4, bow: 0, jag: 0.16 },
    duration: PICKUP_DURATION_S, tracerColor: [0.95, 1, 0.8], muzzleColor: [0.75, 1, 0.2], tracerWidth: 1.4,
    uiColor: '#c4ff2e',
  },
}

export const PICKUP_WEAPONS: readonly SharedGunId[] = ['spread', 'rapid', 'piercing']

export const MAX_PIERCE = Math.max(...Object.values(WEAPONS).map((w) => w.pierce))

/** The run's pickup: `until` is game time (`core/gameClock.ts`), so a pause holds it. */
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
