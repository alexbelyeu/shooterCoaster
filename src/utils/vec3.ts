/** A plain point or direction, for pure modules that stay free of three. */
export interface Vec3 {
  x: number
  y: number
  z: number
}

/** A `Vec3` that is a place, not a direction. */
export type Point3 = Vec3

/** A new point at the origin, for set-up: it allocates. */
export const point = (): Point3 => ({ x: 0, y: 0, z: 0 })
