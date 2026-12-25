/** Smooth 1D value noise, shared by the camera shake and the Flame's flicker (pure, per-frame). */

/** Integer hash -> [-1, 1]. */
function hash1(n: number): number {
  let h = (n | 0) * 374761393
  h = (h ^ (h >>> 13)) * 1274126177
  h ^= h >>> 16
  return ((h >>> 0) / 4294967295) * 2 - 1
}

/** Smooth 1D value noise in [-1, 1] (quintic-interpolated lattice). */
export function smoothNoise1(x: number, seed: number): number {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * f * (f * (f * 6 - 15) + 10)
  const s = (seed | 0) * 7919
  const a = hash1(i + s)
  const b = hash1(i + 1 + s)
  return a + (b - a) * u
}

/** A hash of the lattice point (`ix`, `iy`), 0..1. */
export function lattice(ix: number, iy: number, seed = 0): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth noise over the plane, 0..1, its lattice `cell` apart. */
export function valueNoise(x: number, y: number, cell: number, seed = 0): number {
  const fx = x / cell
  const fy = y / cell
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const sx = (fx - ix) ** 2 * (3 - 2 * (fx - ix))
  const sy = (fy - iy) ** 2 * (3 - 2 * (fy - iy))
  const a = lattice(ix, iy, seed)
  const b = lattice(ix, iy + 1, seed)
  const top = a + (lattice(ix + 1, iy, seed) - a) * sx
  const bottom = b + (lattice(ix + 1, iy + 1, seed) - b) * sx
  return top + (bottom - top) * sy
}
