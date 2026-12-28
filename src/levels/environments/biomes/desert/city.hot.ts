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
