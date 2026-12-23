import type { WorldGun } from '@/combat/weapons/worldGun'

/** Wildfire (#2425): it spreads in short hops through a whole pack. */
export const gun: WorldGun = {
  id: 'wildfire', label: 'Wildfire', shot: { kind: 'chain', reach: 0.4, targets: 9 },
  uiColor: '#a5f',
  icon: 'M12 2q9 10 5 17H7Q3 12 12 2',
}
