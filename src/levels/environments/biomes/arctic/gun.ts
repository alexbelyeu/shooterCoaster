import type { WorldGun } from '@/combat/weapons/worldGun'

/** The Snowball (#2425): fat and heavy, it smashes the ice in its way and rolls on. */
export const gun: WorldGun = {
  id: 'snowball', label: 'Snowball', pierce: 4, hitWidth: 2.8, shot: { kind: 'line', ice: true },
  uiColor: '#97f',
  icon: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
}
