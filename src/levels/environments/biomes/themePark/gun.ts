import type { WorldGun } from '@/combat/weapons/worldGun'

/** Confetti (#2411): it bursts on what it hits and its streamers take what floats beside it. */
export const gun: WorldGun = {
  id: 'confetti', label: 'Confetti', shot: { kind: 'burst', reach: 0.3, targets: 5 },
  uiColor: '#f44',
  icon: 'M12 3v18M4 7l16 10M20 7 4 17',
}
