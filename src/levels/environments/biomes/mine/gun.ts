import type { WorldGun } from '@/combat/weapons/worldGun'

/** The Canary (#2425): it finds two more anywhere in view, lit or not. */
export const gun: WorldGun = {
  id: 'canary', label: 'Canary', shot: { kind: 'chain', reach: 4, targets: 2 },
  uiColor: '#cf3',
  icon: 'M3 7l9 9 9-9',
}
