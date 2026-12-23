import type { WorldGun } from '@/combat/weapons/worldGun'

/** The Chalk Line (#2425): it marks everything straight above and below what it hits. */
export const gun: WorldGun = {
  id: 'chalkLine', label: 'Chalk Line', shot: { kind: 'column', reach: 1.2, targets: 5 },
  uiColor: '#3f7',
  icon: 'M12 2v20M7 7l5-5 5 5M7 17l5 5 5-5',
}
