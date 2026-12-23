/** A world's own prize gun (#2411); pure, and out of `weaponTypes.ts`, which the title loads. */
import { WEAPONS, type Shot, type WeaponType, type WorldGunId } from './weaponTypes'

/** What a world says of its gun (`biomes/<world>/gun.ts`, in its chunk); the rest is Piercing's, but for one target a bullet and a white tracer. */
export interface WorldGun extends Pick<WeaponType, 'label' | 'uiColor'>, Partial<Pick<WeaponType, 'pierce' | 'hitWidth' | 'tracerColor' | 'tracerWidth'>> {
  id: WorldGunId
  shot: Shot
  /** The badge's icon, a stroked path on a 24 × 24 view. */
  icon: string
}

/** Puts a world's gun in the table, once its chunk is in and before a ring can hand it out. */
export function addWorldGun(gun: WorldGun): void {
  WEAPONS[gun.id] = { ...WEAPONS.piercing, pierce: 1, sound: 'prize', tracerColor: [1, 1, 1], muzzleColor: [1, 1, 1], ...gun }
}
