import type { WorldGun } from '@/combat/weapons/worldGun'

/** The Skyrocket (#2425): a near miss sets it off, and it takes two more with it. The wind bends it like any shot. */
export const gun: WorldGun = {
  id: 'skyrocket', label: 'Skyrocket', hitWidth: 2.5, shot: { kind: 'burst', reach: 0.2, targets: 2 },
  uiColor: '#f44',
  icon: 'M12 2v20M7 8l5-6 5 6M8 22h8',
}
