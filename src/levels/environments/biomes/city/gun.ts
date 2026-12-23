import type { WorldGun } from '@/combat/weapons/worldGun'

/** The Live Wire (#2411): its arc jumps on from drone to drone. */
export const gun: WorldGun = {
  id: 'liveWire', label: 'Live Wire', shot: { kind: 'chain', reach: 0.9, targets: 4, jag: 0.12 },
  tracerColor: [0.95, 1, 0.8], tracerWidth: 1.4, uiColor: '#c4ff2e',
  icon: 'M14 2 6 13h5l-1 9 8-12h-5z',
}
