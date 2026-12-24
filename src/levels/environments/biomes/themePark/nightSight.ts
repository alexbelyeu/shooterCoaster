import { buildComet, type NightSight } from '../../shared/nightSight'

/** A shell: a hot white head and an orange spark trail under it, unlit so it reads against the sky. */
export const buildShell = () => buildComet(5, '#fff2c0', 3, 20, '#ff9a2e')

/** The fair's own shells (#2510), three pairs: one shot near the top of its climb bursts over the balloons round it. */
export const nightSight: NightSight = {
  label: 'Light Up the Sky!',
  seconds: 2.8,
  visits: [
    { from: 4.5, at: 9, side: -45, up: 60 },
    { from: 5.3, at: 9.5, side: 45, up: 80 },
    { from: 24.6, at: 29.3, side: 45, up: 90 },
    { from: 25.4, at: 30, side: -45, up: 70 },
    { from: 32, at: 37, side: -45, up: 50 },
    { from: 32.8, at: 37.5, side: 45, up: 70 },
  ],
  radius: 24,
  build: buildShell,
  pose(mesh, k) {
    mesh.scale.set(1.2, 3, 1.2)
    mesh.position.y = -150 * (1 - k) ** 2
  },
  blast: { from: 0.55, reach: 0.4, targets: 4 },
  burst: 'firework',
}
