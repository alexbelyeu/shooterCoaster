import type { WorldGun } from '@/combat/weapons/worldGun'

/** The Harpoon (#2411): one bolt on a rope, through everything on its path. */
export const gun: WorldGun = {
  id: 'harpoon', label: 'Harpoon', pierce: 99, hitWidth: 2.2, shot: { kind: 'line' },
  tracerColor: [0.75, 1, 0.9], tracerWidth: 3.2, uiColor: '#35f29a',
  icon: 'M3 21 20 4M13 4h7v7M9 11v4h4',
}
