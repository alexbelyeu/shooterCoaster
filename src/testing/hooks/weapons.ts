/** The run's gun and weapon pickups. */
import * as THREE from 'three'
import { activeWeapon, pickupRemaining, type PickupWeaponId } from '@/combat/weapons/weaponTypes'
import { gameTime } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { e2ePickups } from '../e2eState'
import { _camDir, _toPickup, _v, _w, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** First-person weapon view-model on screen (CSS px, origin top-left):
     *  bounding box of its projected bounds and the muzzle tip. null before the
     *  first level frame. */
    weapon: E2EWeaponOnScreen | null
    /** Takes the gun out of the picture until the page reloads (`scripts/world-stills.mjs`); false when there is none yet. */
    hideGun: () => boolean
    // ── Weapon pickups (issue #185) ──
    /** The run's gun: the active weapon id, the pickup's id (null with none) and its remaining fraction 1 → 0. */
    weaponState: () => { active: string; pickup: string | null; remaining: number }
    /** Hands the player a pickup's gun, as shooting its ring does. */
    pickUp: (id: PickupWeaponId) => void
    /** The level's pickups: id, track parameter, collected? (and popped), and where it is on screen (CSS px, NDC). */
    pickups: () => E2EPickup[]
  }
}

export interface E2EPickup {
  id: string
  t: number
  collected: boolean
  gone: boolean
  x: number
  y: number
  ndcX: number
  ndcY: number
  onScreen: boolean
  distance: number
}

export interface E2EWeaponOnScreen {
  visible: boolean
  minX: number
  minY: number
  maxX: number
  maxY: number
  tipX: number
  tipY: number
  /** Gun pivot (receiver centre) on screen: pivot → tip is the barrel's direction. */
  pivotX: number
  pivotY: number
  /** Aim point of the last shot (where the tracer ends). */
  shotX: number
  shotY: number
  /** Viewport the box was measured in. */
  width: number
  height: number
}

function readPickups(): E2EPickup[] {
  const cam = probe.camera
  if (!cam) return []
  cam.getWorldPosition(_w)
  return e2ePickups.list.map((p) => {
    _v.copy(p.position).project(cam)
    const ahead = _toPickup.copy(p.position).sub(_w).dot(cam.getWorldDirection(_camDir)) > 0
    return {
      id: p.id,
      t: p.t,
      collected: p.popAge >= 0,
      gone: p.position.y < -9000,
      x: ((_v.x + 1) / 2) * probe.size.width,
      y: ((1 - _v.y) / 2) * probe.size.height,
      ndcX: _v.x,
      ndcY: _v.y,
      onScreen: ahead && p.popAge < 0 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1,
      distance: p.position.distanceTo(_w),
    }
  })
}

export default defineHook({
  install: () => ({
    weapon: null,
    hideGun: () => {
      const gun = probe.scene?.getObjectByName('weapon-viewmodel')
      if (!(gun instanceof THREE.Mesh)) return false
      // Its material, not the mesh: `WeaponViewModel` sets the mesh's `visible` every frame.
      gun.material.visible = false
      return true
    },
    weaponState: () => {
      const { weapon } = useGameStore.getState()
      const now = gameTime()
      return { active: activeWeapon(weapon, now).id, pickup: weapon.id, remaining: pickupRemaining(weapon, now) }
    },
    pickUp: (id) => useGameStore.getState().pickUpWeapon(id),
    pickups: readPickups,
  }),
})
