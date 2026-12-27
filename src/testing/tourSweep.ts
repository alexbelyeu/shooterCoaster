/**
 * The intro tour against the scene as drawn (#2810): the whole flight walked in small steps through the triangles near
 * it. One walk of the scene keeps those, so the thousands of points and rays after it never touch the other meshes.
 */
import * as THREE from 'three'

/** Where the camera is along the tour: intro progress, position and unit view direction. */
export interface SweepPoint {
  progress: number
  at: THREE.Vector3
  dir: THREE.Vector3
}

export interface SweepHit {
  progress: number
  /** The mesh: its own or nearest named parent's name, or its geometry, and where the triangle hit stands. */
  object: string
}

export interface TourSweep {
  /** How close each mesh but the ground comes to the camera, closest first (one that never comes within `near` left out); `ride`: one of `SweepOptions.ride`. */
  nearest: (SweepHit & { distance: number; ride: boolean })[]
  /** Where the camera passes through a surface: into something, or out of it. */
  through: SweepHit[]
  /** The point whose view near things fill the most, and that share (0–1). */
  fullest: SweepHit & { share: number }
}

/** Rays cast over the view at each point, and how far in from the frame's edge the outer ones run. */
const COLUMNS = 9
const ROWS = 5
const EDGE = 0.95

export interface SweepOptions {
  near: number
  /** How close a thing must be to count as filling the view (at most `near`). */
  fills: number
  fov: number
  aspect: number
  ground: ReadonlySet<string>
  ride: ReadonlySet<string>
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _sphere = new THREE.Sphere()
const _box = new THREE.Box3()
const _tri = new THREE.Triangle()
const _ray = new THREE.Ray()
const _hit = new THREE.Vector3()
const _right = new THREE.Vector3()
const _up = new THREE.Vector3()

/** The cells of side `near` the flight comes within `near` of, each with the triangles touching it. */
class NearCells {
  private readonly cells = new Map<string, number[]>()
  readonly bounds = new THREE.Box3()
  constructor(points: readonly SweepPoint[], private readonly near: number) {
    for (const { at } of points) this.bounds.expandByPoint(at)
    this.bounds.expandByScalar(near)
    for (const { at } of points) {
      this.each(_box.makeEmpty().expandByPoint(at).expandByScalar(near), (key) => void (this.cells.has(key) || this.cells.set(key, [])))
    }
  }
  /** Visits the cells `box` covers inside `bounds` until `visit` returns true. */
  private each(box: THREE.Box3, visit: (key: string) => boolean | void): boolean {
    const lo = _a.copy(box.min).max(this.bounds.min).divideScalar(this.near).floor()
    const hi = _b.copy(box.max).min(this.bounds.max).divideScalar(this.near).floor()
    const [x0, y0, z0, x1, y1, z1] = [lo.x, lo.y, lo.z, hi.x, hi.y, hi.z]
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) if (visit(`${x},${y},${z}`)) return true
    return false
  }
  touches(box: THREE.Box3): boolean {
    return this.each(box, (key) => this.cells.has(key))
  }
  add(box: THREE.Box3, triangle: number): void {
    this.each(box, (key) => void this.cells.get(key)?.push(triangle))
  }
  around(at: THREE.Vector3): Set<number> {
    const found = new Set<number>()
    this.each(_box.makeEmpty().expandByPoint(at).expandByScalar(this.near), (key) => this.cells.get(key)?.forEach((t) => found.add(t)))
    return found
  }
}

function nameOf(mesh: THREE.Object3D): string {
  for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (o.name) return o.name
  return (mesh as THREE.Mesh).geometry.type
}

/**
 * Sweeps `points` (the flight, in order) through `meshes`. `near`: how far off things are looked
 * at; the camera is `fov` degrees high and `aspect` wide. Both sides of every triangle count: from inside a solid its
 * walls face away. A mesh named in `ground` is
 * left out of `nearest`, and one in `ride` (what the camera lands inside: the station, the tunnel) out of `fullest`.
 */
export function sweepTour(points: readonly SweepPoint[], meshes: readonly THREE.Mesh[], { near, fills, fov, aspect, ground, ride }: SweepOptions): TourSweep {
  const cells = new NearCells(points, near)
  const corners: number[] = []
  const owner: THREE.Mesh[] = []
  for (const mesh of meshes) collect(mesh, cells, corners, owner)

  const triangle = (t: number) => {
    _tri.a.fromArray(corners, t * 9)
    _tri.b.fromArray(corners, t * 9 + 3)
    _tri.c.fromArray(corners, t * 9 + 6)
    return _tri
  }
  const label = (t: number) => {
    const { a, b, c } = triangle(t)
    const p = _hit.copy(a).add(b).add(c).divideScalar(3)
    return `${nameOf(owner[t])} at (${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)})`
  }
  const isRide = owner.map((mesh) => ride.has(nameOf(mesh)))
  const isGround = owner.map((mesh) => ground.has(nameOf(mesh)))

  const tanY = Math.tan(THREE.MathUtils.degToRad(fov) / 2)
  const nearest = new Map<THREE.Mesh, { distance: number; progress: number; t: number }>()
  let fullest = { share: 0, progress: 0, t: -1 }
  const through: SweepHit[] = []
  points.forEach(({ progress, at, dir }, i) => {
    const around = [...cells.around(at)]
    const close: number[] = []
    for (const t of around) {
      const d = triangle(t).closestPointToPoint(at, _hit).distanceTo(at)
      if (d > near) continue
      close.push(t)
      if (!isGround[t] && d < (nearest.get(owner[t])?.distance ?? Infinity)) nearest.set(owner[t], { distance: d, progress, t })
    }
    const next = points[i + 1]
    if (next && !next.at.equals(at)) {
      const step = next.at.distanceTo(at)
      _ray.origin.copy(at)
      _ray.direction.copy(next.at).sub(at).divideScalar(step)
      const crossed = close.find((t) => {
        const { a, b, c } = triangle(t)
        return _ray.intersectTriangle(a, b, c, false, _hit) && _hit.distanceTo(at) <= step
      })
      if (crossed !== undefined) through.push({ progress, object: label(crossed) })
    }
    if (close.length === 0) return
    _ray.origin.copy(at)
    _right.crossVectors(dir, THREE.Object3D.DEFAULT_UP).normalize()
    _up.crossVectors(_right, dir)
    let filled = 0
    let last = -1
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        const y = ((row / (ROWS - 1)) * 2 - 1) * EDGE * tanY
        const x = ((column / (COLUMNS - 1)) * 2 - 1) * EDGE * tanY * aspect
        _ray.direction.copy(dir).addScaledVector(_right, x).addScaledVector(_up, y).normalize()
        const hit = close.find((t) => {
          if (isRide[t]) return false
          const { a, b, c } = triangle(t)
          return _ray.intersectTriangle(a, b, c, false, _hit) && _hit.distanceTo(at) <= fills
        })
        if (hit === undefined) continue
        filled++
        last = hit
      }
    }
    const share = filled / (ROWS * COLUMNS)
    if (share > fullest.share) fullest = { share, progress, t: last }
  })
  return {
    nearest: [...nearest.values()].sort((a, b) => a.distance - b.distance).map(({ distance, progress, t }) => ({ distance, progress, object: label(t), ride: isRide[t] })),
    through,
    fullest: { share: fullest.share, progress: fullest.progress, object: fullest.t < 0 ? 'nothing' : label(fullest.t) },
  }
}

/** Adds `mesh`'s world triangles (every instance's) that touch `cells`. */
function collect(mesh: THREE.Mesh, cells: NearCells, corners: number[], owner: THREE.Mesh[]): void {
  const { geometry } = mesh
  const { position } = geometry.attributes
  if (!position) return
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  const instanced = mesh as THREE.InstancedMesh
  const { index, drawRange } = geometry
  const from = drawRange.start
  const to = Math.min(index ? index.count : position.count, drawRange.start + drawRange.count)
  for (let k = 0; k < (instanced.isInstancedMesh ? instanced.count : 1); k++) {
    _m.copy(mesh.matrixWorld)
    if (instanced.isInstancedMesh) {
      instanced.getMatrixAt(k, _m)
      _m.premultiply(mesh.matrixWorld)
    }
    _sphere.copy(geometry.boundingSphere!).applyMatrix4(_m)
    if (!cells.touches(_box.makeEmpty().expandByPoint(_sphere.center).expandByScalar(_sphere.radius))) continue
    const m = _m.clone()
    for (let i = from; i + 2 < to; i += 3) {
      _tri.a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(m)
      _tri.b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(m)
      _tri.c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(m)
      const { a, b, c } = _tri
      _box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
      if (!cells.touches(_box)) continue
      cells.add(_box, owner.length)
      corners.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
      owner.push(mesh)
    }
  }
}
