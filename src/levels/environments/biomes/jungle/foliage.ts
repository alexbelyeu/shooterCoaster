// Jungle foliage shading rules (#2014), pure so the tests pin what the leaf shader (`jungleShaders.ts`) draws.

/**
 * What a leaf's colour is multiplied by for which way it faces (`ny`, its unit normal's share of up): warm yellow-green
 * where the sun falls on top, cool blue-green and darker in the shade underneath.
 */
export function foliageTint(ny: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, (ny + 0.6) / 1.4))
  const s = t * t * (3 - 2 * t)
  return [0.66 + s * 0.72, 0.86 + s * 0.4, 0.84]
}

/** Leaflets per side of a fern frond, and how far they sweep toward its tip from rib to edge (`jungleShaders.ts` cuts them). */
export const FROND_LEAFLETS = 9
export const FROND_SWEEP = 0.7

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Whether a point of a frond card is leaf, as the shader cuts it: `u` across the card (0.5 the rib), `v` from base to
 * tip, `aa` the leaflet pattern's change per pixel. A comb of leaflets narrowing toward their tips off a solid rib; the
 * leaflets widen into a solid card as they get finer than a pixel or two, so a far fern doesn't shimmer.
 */
export function frondLeaf(u: number, v: number, aa: number): boolean {
  const side = Math.abs(u - 0.5) * 2
  if (side <= 0.08) return true
  const phase = v * FROND_LEAFLETS - side * FROND_SWEEP
  const width = 0.46 * Math.sqrt(Math.max(0, 1 - side))
  const leaf = 1 - smoothstep(width - aa, width + aa, Math.abs(phase - Math.floor(phase) - 0.5))
  return leaf + (1 - leaf) * smoothstep(0.2, 0.45, aa) >= 0.5
}

/**
 * How far (x, z) is from the middle of the opening's worn path (#2771), as the ground's shader measures it: right of the
 * rails from the station (z 630), cutting inside their first bend, then straight on to the temple. The path is the edge
 * where these three half-planes meet.
 */
export function pathDistance(x: number, z: number): number {
  return Math.abs(Math.max(z - 630, 0.479 * z - 0.878 * x - 650, -0.898 * x - 0.441 * z - 209))
}
