/** The links a world's gun (#2411) draws between the targets one shot took: a fixed pool, drawn by `ShotLinks.tsx`. */
import * as THREE from 'three'
import { WEAPONS, type WeaponType } from '@/combat/weapons/weaponTypes'

export const LINK_S = 0.28

export interface ShotLink {
  from: THREE.Vector3
  to: THREE.Vector3
  weapon: WeaponType
  /** Game seconds since the hit; past `LINK_S` it is free. */
  age: number
}

const LINKS = 24
export const shotLinks: ShotLink[] = []
for (let i = 0; i < LINKS; i++) shotLinks.push({ from: new THREE.Vector3(), to: new THREE.Vector3(), weapon: WEAPONS.blaster, age: LINK_S })

let next = 0

/** The oldest gives way when all are out. */
export function addShotLink(from: THREE.Vector3, to: THREE.Vector3, weapon: WeaponType): void {
  const link = shotLinks[next]
  next = (next + 1) % LINKS
  link.from.copy(from)
  link.to.copy(to)
  link.weapon = weapon
  link.age = 0
}
