import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Multi-coloured props in one draw call: vertex-colour each primitive, place it,
// merge, and render with `vertexColors: true`.

const _m = new THREE.Matrix4()
const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3(1, 1, 1)
const _c = new THREE.Color()

/** Non-indexed copy of `geo` (which is disposed), painted, scaled, rotated then moved. */
export function painted(
  geo: THREE.BufferGeometry,
  color: Paint,
  position: [number, number, number] = [0, 0, 0],
  rotation?: [number, number, number],
  scale?: [number, number, number],
): THREE.BufferGeometry {
  return paintedAt(geo, color, pose(position, rotation, scale, _m))
}

/** One colour, or one per triangle picked by its centroid in the part's own frame (before the matrix). */
export type Paint = THREE.ColorRepresentation | ((x: number, y: number, z: number) => THREE.ColorRepresentation)

/** Like `painted`, placed by any matrix (nested groups, scale); a mirroring matrix keeps faces front-facing. */
export function paintedAt(
  geo: THREE.BufferGeometry,
  color: Paint,
  matrix: THREE.Matrix4,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  g.deleteAttribute('uv')
  if (!g.attributes.normal) g.computeVertexNormals()
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  if (typeof color !== 'function') _c.set(color)
  for (let i = 0; i < pos.count; i += 3) {
    if (typeof color === 'function') {
      _c.set(color(
        (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
        (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
        (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3,
      ))
    }
    for (let k = 0; k < 3; k++) _c.toArray(colors, (i + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.applyMatrix4(matrix)
  if (matrix.determinant() < 0) flipWinding(g)
  return g
}

/** A flat plate: colour, middle, half sizes, turn and corners. */
export type Plate = readonly [color: string, x: number, y: number, w: number, h: number, turn: number, corners: number]

/** A flat creature facing +z out of `plates`, back to front, a unit apart. */
export const plated = (plates: readonly Plate[]): THREE.BufferGeometry =>
  mergePainted(plates.map(([color, x, y, w, h, turn, corners], k) => painted(new THREE.CircleGeometry(1, corners), color, [x, y, k], [0, 0, turn], [w, h, 1])))

/** `p` as a new three vector. */
export const vec = (p: THREE.Vector3Like): THREE.Vector3 => new THREE.Vector3().copy(p)

/** Local transform as a matrix (into `out`, or a new one), as three composes position / rotation / scale. */
export function pose(
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
  out = new THREE.Matrix4(),
): THREE.Matrix4 {
  return out.compose(_p.set(...position), _q.setFromEuler(_e.set(...rotation)), _s.set(...scale))
}

/** A ball of `color` at `at`, `size` its half sizes. */
export const paintedBall = (color: string, at: [number, number, number], size: [number, number, number]): THREE.BufferGeometry =>
  painted(new THREE.SphereGeometry(1, 14, 10), color, at, undefined, size)

/** A box of `color` at `at`, `size` its width, height and depth, turned `yaw`. */
export const paintedBox = (color: Paint, at: [number, number, number], size: [number, number, number], yaw = 0): THREE.BufferGeometry =>
  painted(new THREE.BoxGeometry(...size), color, at, [0, yaw, 0])

/** Which of a piece's parts a box or cone is: fixed, moved by its hit, or standing in the moved one's place after it. */
export type Part = 0 | 1 | 2
/** One block of a piece from its spot's middle: size, colour, middle, part, then a round one's sides and its top's share of its foot (0 sides: a box), and its turn. */
export type Block = readonly [w: number, h: number, d: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, part?: Part, sides?: number, top?: number, turn?: [x: number, y: number, z: number]]

/** A block's geometry, its middle measured from (`px`, `py`). */
export const blockGeometry = ([w, h, d, color, x, y, z, , sides, top, turn]: Block, px = 0, py = 0): THREE.BufferGeometry =>
  painted(sides ? new THREE.CylinderGeometry(top, 1, 1, sides) : new THREE.BoxGeometry(), color, [x - px, y - py, z], turn, [w, h, d])

/** Two round white eyes `x` either side of the middle, facing +z, their pupils `color`. */
export const eyes = (color: string, x: number, y: number, z: number): THREE.BufferGeometry[] =>
  [-1, 1].flatMap((s) => [paintedBall('#ffffff', [x * s, y, z], [9, 10, 5]), paintedBall(color, [(x - 2) * s, y - 1, z + 4], [4, 6, 4])])

/** Swap the 2nd and 3rd corner of every triangle of a non-indexed geometry. */
export function flipWinding(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const attr of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const { array, itemSize } = attr
    for (let t = 0; t < attr.count; t += 3) {
      for (let k = 0; k < itemSize; k++) {
        const b = (t + 1) * itemSize + k
        const c = (t + 2) * itemSize + k
        const tmp = array[b]
        array[b] = array[c]
        array[c] = tmp
      }
    }
  }
  return g
}

/** A geometry of `attributes`' values, vertex after vertex: three to a vertex, or as many as `sizes` says. */
export function geometryOf(attributes: Record<string, ArrayLike<number>>, sizes: Record<string, number> = {}): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  for (const [name, values] of Object.entries(attributes)) g.setAttribute(name, new THREE.Float32BufferAttribute(values, sizes[name] ?? 3))
  return g
}

/** Flat polygon from triangle corners [x, y, z, ...]. */
export function paintedPolygon(corners: number[], color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = geometryOf({ position: corners })
  g.computeVertexNormals()
  return painted(g, color)
}

type Vec3 = [number, number, number]

/** One-colour parts (fresh, disposed) placed by position / rotation / scale as their meshes were, merged into one geometry: one draw call per material. */
export function placedParts(parts: [geo: THREE.BufferGeometry, position: Vec3, rotation?: Vec3, scale?: Vec3][]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map(([geo, p, r, s]) => geo.applyMatrix4(pose(p, r, s))))
  for (const [geo] of parts) geo.dispose()
  return g
}

/** Lays a part standing along y with its middle at the origin from `a` to `b`, stretched `stretch` along it. */
export function alongMatrix(a: THREE.Vector3, b: THREE.Vector3, stretch = 1): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, b.clone().sub(a).normalize())
  return new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q, new THREE.Vector3(1, stretch, 1))
}

/** A strand from `a` to `b`, `r` thick at `a` and `taper` of that at `b`, `open` at its ends. */
export function strand(a: THREE.Vector3, b: THREE.Vector3, r: number, color: Paint, sides = 3, taper = 0.8, open = true): THREE.BufferGeometry {
  return paintedAt(new THREE.CylinderGeometry(r * taper, r, a.distanceTo(b), sides, 1, open), color, alongMatrix(a, b))
}

/** A square limb from `a` (radius `r0`) to `b` (radius `r1`), open-ended: its joints sit inside the next part. */
export function strut(a: [number, number, number], b: [number, number, number], r0: number, r1: number, color: Paint): THREE.BufferGeometry {
  return strand(new THREE.Vector3(...a), new THREE.Vector3(...b), r0, color, 4, r1 / r0)
}

/** Merges the parts (painted, or any whose attributes match) and disposes them. */
export function mergePainted(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  g.computeBoundingSphere()
  return g
}

/** Lighter on top, darker underneath (the enemy briefs' gradient), from each vertex's normal. */
export function sunShaded(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.attributes.normal
  const c = g.attributes.color
  for (let i = 0; i < c.count; i++) {
    const k = 0.8 + 0.22 * n.getY(i)
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k)
  }
  return g
}
