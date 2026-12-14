import * as THREE from 'three'

/**
 * Level 5's drakes that catch the lava bombs (#1387, `biomes/volcanic/LavaBombs.tsx`): each drake on the field holds a
 * slot here. A bomb claims one, and from then on flies it: it writes where the drake is and which way it faces each
 * frame, and the drake (`InfernalDrake.tsx`) takes that in place of its circle, until `gone` sends it off unscored.
 */
export interface DrakeSlot {
  id: string
  /** The drake's own position (its group's, in the world), once it is circling: null while it flies in. */
  pos: THREE.Vector3 | null
  /** A bomb is flying it. */
  claimed: boolean
  /** Where the bomb puts it this frame, and its heading (radians about Y, its nose along +Z at 0). */
  to: THREE.Vector3
  yaw: number
  /** It has flown off with the run: it leaves unscored. */
  gone: boolean
}

const slots: DrakeSlot[] = []

export function createDrakeSlot(id: string): DrakeSlot {
  return { id, pos: null, claimed: false, to: new THREE.Vector3(), yaw: 0, gone: false }
}

export function addDrakeSlot(slot: DrakeSlot): void {
  slots.push(slot)
}

export function removeDrakeSlot(slot: DrakeSlot): void {
  const i = slots.indexOf(slot)
  if (i >= 0) slots.splice(i, 1)
}

/** Every drake on the field, walked by index (no iterator). */
export function drakeSlots(): readonly DrakeSlot[] {
  return slots
}

/** Lets a drake go back to its circle (a new run, or its bomb burst before the catch). */
export function releaseDrake(slot: DrakeSlot): void {
  slot.claimed = false
  slot.gone = false
}
