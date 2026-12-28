import type { Matrix4 } from 'three'
import type { StoneBlock } from './pyramidStone'

type XZ = { x: number; z: number }

/**
 * The Giant Scorpion brings down what hides it from the rider and what stands about it: up to `beyond` past it, and either side
 * as far as its claws reach (`wide`) and half a tower's width (`margin`).
 */
const PLOUGHS = { beyond: 210, wide: 200, margin: 90 } as const

/** Whether the tower at `tower` comes down before a scorpion at `boss` for a rider at `eye`. */
export function broughtDown(tower: XZ, eye: XZ, boss: XZ): boolean {
  const dx = boss.x - eye.x
  const dz = boss.z - eye.z
  const far = Math.hypot(dx, dz)
  const x = tower.x - eye.x
  const z = tower.z - eye.z
  const ahead = (x * dx + z * dz) / far
  return ahead > 0 && ahead < far + PLOUGHS.beyond && Math.abs(x * dz - z * dx) / far < (PLOUGHS.wide * ahead) / far + PLOUGHS.margin
}

/** Whether the Giant Scorpion at `boss` ploughs through the house at `house`: too low to hide it, a house stands until its claws reach it. */
export function ploughedThrough(house: XZ, boss: XZ): boolean {
  return Math.hypot(house.x - boss.x, house.z - boss.z) < PLOUGHS.wide + PLOUGHS.margin
}

type XYZ = { x: number; y: number; z: number }

/** Whether a jetty's `blocks`, grown by `margin`, stand between `eye` and `at`; `screens` from `jettyScreens`. */
export function jettyHides(screens: readonly Matrix4[], blocks: readonly StoneBlock[], eye: XYZ, at: XYZ, margin: number): boolean {
  for (let j = 0; j < screens.length; j++) {
    const m = screens[j].elements
    for (let b = 0; b < blocks.length; b++) {
      const { pos, size } = blocks[b]
      let from = 0
      let to = 1
      for (let i = 0; i < 3 && from <= to; i++) {
        const a = m[i] * eye.x + m[i + 4] * eye.y + m[i + 8] * eye.z + m[i + 12] - pos[i]
        const d = m[i] * (at.x - eye.x) + m[i + 4] * (at.y - eye.y) + m[i + 8] * (at.z - eye.z)
        const half = size[i] / 2 + margin
        if (Math.abs(d) < 1e-6) {
          if (Math.abs(a) > half) to = -1
          continue
        }
        const near = (-Math.sign(d) * half - a) / d
        const far = (Math.sign(d) * half - a) / d
        from = Math.max(from, near)
        to = Math.min(to, far)
      }
      if (from <= to) return true
    }
  }
  return false
}
