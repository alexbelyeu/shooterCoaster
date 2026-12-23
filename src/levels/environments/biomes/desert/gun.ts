import type { WorldGun } from '@/combat/weapons/worldGun'

/** The Sidewinder (#2425): it slips sideways through everything level with what it hits. */
export const gun: WorldGun = {
  id: 'sidewinder', label: 'Sidewinder', shot: { kind: 'row', reach: 1.8, targets: 5 },
  uiColor: '#af3',
  icon: 'M2 12q5-9 10 0t10 0',
}
