import * as THREE from 'three'

// Jungle leaves (#2014): crowns, clumps and ferns keep their few triangles (the level's triangle budget has little room)
// and lose their facets: every normal points out of the whole leaf mass, so the light rolls over it as over one soft
// clump; `jungleShaders.ts` `withLeafShade` adds the leaf grain, the sun / shade tint and the fronds' leaflets.

const _c = new THREE.Vector3()
const _n = new THREE.Vector3()

/**
 * Points each normal out of the geometry's centre (`drop` under it, for a fan of fronds lit as a dome), as an ellipsoid
 * `squash`ed that much in y would; returns `g`.
 */
export function wrapNormals(g: THREE.BufferGeometry, squash = 1, drop = 0): THREE.BufferGeometry {
  g.computeBoundingBox()
  g.boundingBox!.getCenter(_c).y -= drop
  const p = g.attributes.position
  const n = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    _n.set(p.getX(i) - _c.x, (p.getY(i) - _c.y) / (squash * squash), p.getZ(i) - _c.z).normalize()
    n.setXYZ(i, _n.x, _n.y, _n.z)
  }
  return g
}

/** Where on its frond each corner of `fernGeometry`'s triangles is (across, rib at 0.5; base to tip): the leaflet cut's. */
const FROND_CORNERS = [0.5, 0, 0, 0.5, 0.5, 1, 0.5, 0, 0.5, 1, 1, 0.5]

/** Gives a fern of `fronds` two-triangle fronds (base, left, tip; base, tip, right) the `frond` attribute; returns `g`. */
export function withFronds(g: THREE.BufferGeometry, fronds: number): THREE.BufferGeometry {
  const uv = Array.from({ length: fronds }, () => FROND_CORNERS).flat()
  g.setAttribute('frond', new THREE.Float32BufferAttribute(uv, 2))
  return g
}
