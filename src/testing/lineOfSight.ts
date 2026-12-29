/**
 * What a rider can actually shoot (#925): the pacing gate and the ride review count a target only when it is inside the
 * view, big enough to read (`MIN_ENEMY_PX`) and not hidden (`SightOccluders`). Counting every live enemy whose centre
 * projects into the viewport passed the gym's ride with stretches where every enemy was behind a wall, across the hall
 * as a speck, or under the floor (Alex's playtest, 23 Nov).
 *
 * Test tooling only (`?e2e=1`): it walks the scene and raycasts, so nothing in the game's frame loop calls it.
 */
import * as THREE from 'three'
import { MIN_ENEMY_PX, REFERENCE_VIEWPORT_H, projectedPx } from '@/entities/enemies/enemyReadability'

/** One live target to judge: its centre, the world size it reads at, and the objects that draw it (left out as occluders). */
export interface SightTarget {
  id: string
  /** Which of `SightOccluders` can hide it. */
  kind: keyof SightOccluders
  position: THREE.Vector3
  /** World units across: an enemy's silhouette (`ENEMY_SILHOUETTE`), a weak point's hit diameter. */
  size: number
  /** Its hit radius: a wall nearer the camera than the centre minus this hides it. */
  radius: number
  /**
   * The middle of what draws it (`drawnCentre`), when that is not `position`: a ground enemy stands its origin at its feet,
   * where a ridge of terrain hides the point while its body stands in plain view (level 5's golems, #937). It is in sight
   * when either line is clear.
   */
  body?: THREE.Vector3
}

/** The meshes that hide each kind of target (#2442). */
export interface SightOccluders {
  /** The world, solid-looking lava and the boss. */
  enemy: readonly THREE.Mesh[]
  /** A boss's weak point or projectile: the world. Its own body would hide it, and the Titan fights out of lava. */
  boss: readonly THREE.Mesh[]
  /** A set piece's target (a prop, a crate, the golden target): the world and solid-looking lava. */
  setPiece: readonly THREE.Mesh[]
}

export type SightVerdict = 'shootable' | 'offscreen' | 'tiny' | 'occluded'

export interface SightCounts {
  shootable: number
  /** In the viewport, readable, but behind the world. */
  occluded: number
  /** In the viewport and in sight, but under `MIN_ENEMY_PX`. */
  tiny: number
  /** The shootable targets' ids. */
  ids: string[]
}

const _ray = new THREE.Raycaster()
const _cam = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _ndc = new THREE.Vector3()
const _hits: THREE.Intersection[] = []

/** How far in from its `uv.x` edges a material looks solid though it writes no depth (`createLavaMaterial`, a champion's light); undefined for any other. */
const solidFrom = (m: THREE.Material | THREE.Material[]): number | undefined => (Array.isArray(m) ? undefined : m.userData.solidFrom)

/** A material that hides what is behind it: drawn, writing depth, not see-through. */
function opaque(m: THREE.Material): boolean {
  return m.visible && m.depthWrite && m.colorWrite && (!m.transparent || m.opacity >= 0.9) && !m.alphaTest
}

/**
 * A drawn mesh that is opaque or looks it (`solidFrom`), unless it is marked `userData.seeThrough`: the death debris (`ParticleExplosion`), which a player
 * shoots through and which ages on the frame's time, so the sight it took depended on the runner's frame rate (#1107).
 */
function occludes(o: THREE.Object3D, camera: THREE.Camera): boolean {
  if (!(o instanceof THREE.Mesh) || !o.layers.test(camera.layers) || o.userData.seeThrough) return false
  const m = o.material as THREE.Material | THREE.Material[]
  if (Array.isArray(m)) return m.some(opaque)
  return opaque(m) || (m.visible && solidFrom(m) !== undefined)
}

/**
 * The scene's visible meshes that look solid, skipping `skip`'s subtrees (the targets themselves, the boss) and anything
 * hidden or hung on the camera (the weapon).
 */
function collectOccluders(scene: THREE.Object3D, camera: THREE.Camera, skip: ReadonlySet<THREE.Object3D>): THREE.Mesh[] {
  const out: THREE.Mesh[] = []
  const walk = (o: THREE.Object3D) => {
    if (!o.visible || skip.has(o) || o === camera) return
    if (occludes(o, camera)) {
      // InstancedMesh.raycast culls by a bounding sphere it computes once: a prop whose instances moved since would be missed.
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).boundingSphere = null
      out.push(o as THREE.Mesh)
    }
    for (const c of o.children) walk(c)
  }
  walk(scene)
  return out
}

/** `own`: the enemies' objects, which hide nothing. `boss`: its body and parts. */
export function sightOccluders(
  scene: THREE.Object3D,
  camera: THREE.Camera,
  own: ReadonlySet<THREE.Object3D>,
  boss: readonly THREE.Object3D[],
): SightOccluders {
  const setPiece = collectOccluders(scene, camera, new Set([...own, ...boss]))
  return {
    enemy: boss.length > 0 ? collectOccluders(scene, camera, own) : setPiece,
    boss: setPiece.filter((o) => solidFrom(o.material) === undefined),
    setPiece,
  }
}

/** Whether a target is shootable from `camera`, and if not, why. */
export function judgeTarget(
  t: SightTarget,
  camera: THREE.Camera,
  occluders: SightOccluders,
): SightVerdict {
  camera.getWorldPosition(_cam)
  _ndc.copy(t.position).project(camera)
  if (_ndc.z > 1 || Math.abs(_ndc.x) > 1 || Math.abs(_ndc.y) > 1) return 'offscreen'
  camera.getWorldDirection(_dir)
  const ahead = _ndc.copy(t.position).sub(_cam)
  if (ahead.dot(_dir) <= 0) return 'offscreen'
  const distance = ahead.length()
  const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 80
  // `MIN_ENEMY_PX` is px of a 720 px tall view: the same share of any viewport.
  if (projectedPx(t.size, distance, REFERENCE_VIEWPORT_H, fov) < MIN_ENEMY_PX) return 'tiny'
  const meshes = occluders[t.kind]
  if (clearLine(t.position, t.radius, meshes)) return 'shootable'
  return t.body && clearLine(t.body, t.radius, meshes) ? 'shootable' : 'occluded'
}

/** Triangle corners in one of `chunkBoxes`' boxes. */
const CHUNK = 192
/** Under this many corners a mesh is cast at whole. */
const CHUNKED_FROM = CHUNK * 4

interface Chunks {
  position: THREE.BufferAttribute
  index: THREE.BufferAttribute | null
  version: number
  indexVersion: number | undefined
  boxes: THREE.Box3[]
}
const _chunks = new WeakMap<THREE.BufferGeometry, Chunks>()
const _corner = new THREE.Vector3()
const _sphere = new THREE.Sphere()
const _toLocal = new THREE.Matrix4()
const _localRay = new THREE.Ray()
const _entry = new THREE.Vector3()

/** The local box round each run of `CHUNK` corners, kept until the geometry's positions or index change. */
function chunkBoxes(geometry: THREE.BufferGeometry, position: THREE.BufferAttribute): THREE.Box3[] {
  const { index } = geometry
  const known = _chunks.get(geometry)
  if (known && known.position === position && known.index === index && known.version === position.version && known.indexVersion === index?.version) return known.boxes
  const corners = (index ?? position).count
  const boxes: THREE.Box3[] = []
  for (let start = 0; start < corners; start += CHUNK) {
    const box = new THREE.Box3()
    for (let i = start; i < Math.min(start + CHUNK, corners); i++) box.expandByPoint(_corner.fromBufferAttribute(position, index ? index.getX(i) : i))
    // A flat chunk's box has no depth: the margin keeps rounding from missing it.
    boxes.push(box.expandByScalar(1e-4 * (1 + box.getSize(_corner).length() + box.getCenter(_corner).length())))
  }
  _chunks.set(geometry, { position, index, version: position.version, indexVersion: index?.version, boxes })
  return boxes
}

/**
 * `o.raycast` with the same hits (#3055), cast only at the runs of triangles whose box the ray meets: every triangle of the
 * terrain and the track for every target was two thirds of a ride review.
 */
export function raycastNear(o: THREE.Mesh, ray: THREE.Raycaster, hits: THREE.Intersection[]): void {
  const { geometry } = o
  const position = geometry.attributes.position
  const { start, count } = geometry.drawRange
  const special = (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || o.raycast !== THREE.Mesh.prototype.raycast
  if (special || !(position instanceof THREE.BufferAttribute) || geometry.morphAttributes.position || start % 3 !== 0 || (geometry.index ?? position).count < CHUNKED_FROM) {
    o.raycast(ray, hits)
    return
  }
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  if (!ray.ray.intersectsSphere(_sphere.copy(geometry.boundingSphere!).applyMatrix4(o.matrixWorld))) return
  const boxes = chunkBoxes(geometry, position)
  _localRay.copy(ray.ray).applyMatrix4(_toLocal.copy(o.matrixWorld).invert())
  const end = start + count
  try {
    for (let i = 0; i < boxes.length; i++) {
      const from = Math.max(start, i * CHUNK)
      const to = Math.min(end, (i + 1) * CHUNK)
      if (from >= to || !_localRay.intersectBox(boxes[i], _entry)) continue
      geometry.setDrawRange(from, to - from)
      o.raycast(ray, hits)
    }
  } finally {
    geometry.setDrawRange(start, count)
  }
}

/** No occluder between the camera (`_cam`) and `point`, short of `radius` before it. */
function clearLine(point: THREE.Vector3, radius: number, occluders: readonly THREE.Mesh[]): boolean {
  _dir.copy(point).sub(_cam)
  const distance = _dir.length()
  _ray.set(_cam, _dir.divideScalar(distance))
  _ray.near = 0
  _ray.far = Math.max(0, distance - radius)
  for (const o of occluders) {
    _hits.length = 0
    raycastNear(o, _ray, _hits)
    const edge = solidFrom(o.material) ?? 0
    if (_hits.some((h) => h.distance <= _ray.far && (!edge || !h.uv || Math.abs(h.uv.x - 0.5) <= 0.5 - edge))) return false
  }
  return true
}

const _box = new THREE.Box3()
const _meshBox = new THREE.Box3()

/** The centre of the world box round `object`'s visible meshes (its matrices as last rendered); null when none draws. */
export function drawnCentre(object: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 | null {
  _box.makeEmpty()
  object.traverseVisible((o) => {
    const geometry = (o as THREE.Mesh).geometry
    if (!(o instanceof THREE.Mesh) || !geometry) return
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    _box.union(_meshBox.copy(geometry.boundingBox!).applyMatrix4(o.matrixWorld))
  })
  return _box.isEmpty() ? null : _box.getCenter(out)
}

export function countSight(
  targets: readonly SightTarget[],
  camera: THREE.Camera,
  occluders: SightOccluders,
): SightCounts {
  const out: SightCounts = { shootable: 0, occluded: 0, tiny: 0, ids: [] }
  for (const t of targets) {
    const v = judgeTarget(t, camera, occluders)
    if (v === 'shootable') {
      out.shootable++
      out.ids.push(t.id)
    } else if (v === 'occluded') out.occluded++
    else if (v === 'tiny') out.tiny++
  }
  return out
}

/**
 * Bunching (#1058): the most points (screen px) inside one aim-assist circle of `radius` centred on one of them, the
 * targets a single sweep of the blaster takes. A cluster parked in front of the camera meets the pacing gate cheaply and
 * makes the run easy; this is the number that says so.
 */
export function largestCluster(points: readonly { x: number; y: number }[], radius: number): number {
  const r2 = radius * radius
  let best = 0
  for (const p of points) {
    let n = 0
    for (const q of points) if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 <= r2) n++
    best = Math.max(best, n)
  }
  return best
}
