import * as THREE from 'three'
import { sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { FIREWORK_SHOW_EVENT } from '@/effects/fireworkEvents'
import { useGameStore } from '@/store/useGameStore'
import type { NightSight } from '../../shared/nightSight'
import { mergePainted, painted } from '../../shared/paintedParts'

/** A shell: a hot white head and an orange spark trail under it, unlit so it reads against the sky. */
export const buildShell = () =>
  mergePainted([
    painted(new THREE.IcosahedronGeometry(5, 1), '#fff2c0'),
    painted(new THREE.ConeGeometry(3, 20, 8), '#ff9a2e', [0, -13, 0], [Math.PI, 0, 0]),
  ])

/** The fair's own shells (#2532), three pairs: one shot near the top of its climb bursts over the balloons round it, a lower one takes the nearest only. */
export const nightSight: NightSight = {
  label: 'Light Up the Sky!',
  seconds: 2.8,
  // Tuples: the chunk is at its budget.
  visits: [[4.5, 9, -45, 60], [5.3, 9.5, 45, 80], [16.8, 20.1, -45, 50], [17.4, 20.7, 45, 50], [32, 37, -45, 50], [32.8, 37.5, 45, 70]]
    .map(([from, at, side, up]) => ({ from, at, side, up })),
  radius: 24,
  build: buildShell,
  pose(mesh, k) {
    mesh.scale.set(1.2, 3, 1.2)
    mesh.position.y = -150 * (1 - k) ** 2
  },
  call: () => sfx().fireworkWhistle(2.8, useGameStore.getState().timeScale),
  blast: { from: 0.55, reach: 0.4, targets: 4 },
  end: (at) => eventBus.emit(FIREWORK_SHOW_EVENT, at),
}
