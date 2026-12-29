import type { Point3 } from './vec3'

/** Copies `p` into `out`. */
export function copyPoint(out: Point3, p: Point3): void {
  out.x = p.x
  out.y = p.y
  out.z = p.z
}
