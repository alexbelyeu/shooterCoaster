/** How much of the picture one creature covers as drawn (#3403): its own materials and vertex shaders in a small target, behind the world's depth. */
import { EnemyFleet } from '@/entities/enemies/enemyFleet'
import * as THREE from 'three'

export interface Cover {
  id: string
  type: string
  /** Of the picture, 0..1. */
  share: number
}

export interface CoverSubject {
  id: string
  type: string
  object: THREE.Object3D
}

const COVER_FLOOR = 0.1
const TARGET_LONG_SIDE = 160
/** A pixel counts from this alpha up: a faint beam or halo covers nothing. */
const COVER_ALPHA = 64

const _sphere = new THREE.Sphere()
const _clear = new THREE.Color()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _size = new THREE.Vector2()

/** The length of the view's -1..1 that [x - r, x + r] can take seen from `depth - r` to `depth + r` at focal length `f`. */
function spanOf(x: number, r: number, depth: number, f: number): number {
  const lo = ((x - r) * f) / (depth + (x < r ? -r : r))
  const hi = ((x + r) * f) / (depth + (x > -r ? -r : r))
  return Math.max(0, Math.min(1, hi) - Math.max(-1, lo))
}

/** The most of the picture `object` can take, by its visible meshes' bounding spheres. */
export function coverBound(object: THREE.Object3D, camera: THREE.Camera): number {
  let bound = 0
  const p = camera.projectionMatrix.elements
  object.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const { geometry } = o
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    _sphere.copy(geometry.boundingSphere!).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    const { center, radius } = _sphere
    const depth = -center.z
    if (depth <= -radius) return
    bound += depth <= radius ? 1 : (spanOf(center.x, radius, depth, p[0]) * spanOf(center.y, radius, depth, p[5])) / 4
  })
  return Math.min(1, bound)
}

const shownInScene = (o: THREE.Object3D | null): boolean => !o || (o.visible && shownInScene(o.parent))

let target: THREE.WebGLRenderTarget | null = null
let pixels = new Uint8Array(0)

function drawnShare(gl: THREE.WebGLRenderer, camera: THREE.Camera, object: THREE.Object3D, into: THREE.WebGLRenderTarget): number {
  // A seated enemy's own mesh is off every layer while its fleet draws it (`enemyFleet.ts`).
  const unseated: THREE.Object3D[] = []
  object.traverse((o) => {
    if (o.layers.mask !== 0) return
    o.layers.enable(0)
    unseated.push(o)
  })
  const auto = object.matrixWorldAutoUpdate
  object.matrixWorldAutoUpdate = false
  gl.render(object, camera)
  object.matrixWorldAutoUpdate = auto
  for (const o of unseated) o.layers.mask = 0
  gl.readRenderTargetPixels(into, 0, 0, into.width, into.height, pixels)
  let covered = 0
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] >= COVER_ALPHA) covered++
  return covered / (into.width * into.height)
}

/**
 * The `subjects` covering at least `COVER_FLOOR` of the picture in the frame last rendered, largest first. The world is drawn
 * (its depth, without any of `creatures` or the `gun`) only once a creature alone is that large, so most steps draw little.
 */
export function measureCover(
  gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  subjects: readonly CoverSubject[], creatures: readonly THREE.Object3D[], gun: THREE.Material | null,
): Cover[] {
  const near = subjects.filter(({ object }) => shownInScene(object) && coverBound(object, camera) >= COVER_FLOOR)
  if (!near.length) return []
  gl.getSize(_size)
  const scale = TARGET_LONG_SIDE / Math.max(_size.x, _size.y)
  const width = Math.round(_size.x * scale)
  const height = Math.round(_size.y * scale)
  if (target?.width !== width || target.height !== height) {
    target?.dispose()
    target = new THREE.WebGLRenderTarget(width, height)
    pixels = new Uint8Array(width * height * 4)
  }
  const into = target
  const before = {
    target: gl.getRenderTarget(), alpha: gl.getClearAlpha(), autoClear: gl.autoClear,
    shadows: gl.shadowMap.autoUpdate, matrices: scene.matrixWorldAutoUpdate,
  }
  gl.getClearColor(_clear)
  gl.setRenderTarget(into)
  gl.setClearColor(0, 0)
  gl.autoClear = false
  gl.shadowMap.autoUpdate = false
  // Every pass draws the frame as it was rendered: a matrix update would also have the fleets gather their seats again.
  scene.matrixWorldAutoUpdate = false
  const large = near.filter(({ object }) => {
    gl.clear()
    return drawnShare(gl, camera, object, into) >= COVER_FLOOR
  })
  const covers: Cover[] = []
  if (large.length) {
    gl.clear()
    drawWorld(gl, scene, camera, creatures, gun)
    const away = ({ object }: CoverSubject, v: THREE.Vector3) => object.getWorldPosition(v).distanceToSquared(camera.position)
    // Nearest first: each one's depth stays, so a creature behind another counts only for what shows.
    large.sort((a, b) => away(a, _a) - away(b, _b))
    for (const { id, type, object } of large) {
      gl.clear(true, false, false)
      const share = drawnShare(gl, camera, object, into)
      if (share >= COVER_FLOOR) covers.push({ id, type, share: Math.round(share * 1000) / 1000 })
    }
  }
  scene.matrixWorldAutoUpdate = before.matrices
  gl.shadowMap.autoUpdate = before.shadows
  gl.autoClear = before.autoClear
  gl.setClearColor(_clear, before.alpha)
  gl.setRenderTarget(before.target)
  return covers.sort((a, b) => b.share - a.share)
}

function drawWorld(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, creatures: readonly THREE.Object3D[], gun: THREE.Material | null) {
  const hidden: { visible: boolean }[] = scene.children.filter((o) => o instanceof EnemyFleet)
  hidden.push(...creatures)
  if (gun) hidden.push(gun)
  const shown = hidden.filter((o) => o.visible)
  for (const o of shown) o.visible = false
  gl.render(scene, camera)
  for (const o of shown) o.visible = true
}
