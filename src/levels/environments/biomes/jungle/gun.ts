import type { WorldGun } from '@/combat/weapons/worldGun'

/** The Twin Fang (#2425): it goes through three, and each bite takes the nearest one beside it. */
export const gun: WorldGun = {
  id: 'twinFang', label: 'Twin Fang', pierce: 3, shot: { kind: 'chain', reach: 0.5, targets: 1 },
  uiColor: '#f44',
  icon: 'M4 4l4 16 4-16 4 16 4-16',
}
