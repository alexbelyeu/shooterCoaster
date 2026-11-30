import * as THREE from 'three'

/** Most drawn parts of the enemies in view the photo keeps (#701): a world matrix each. */
export const PHOTO_MAX_PARTS = 512

/**
 * The on-ride photo's moment (#701), written in place on the frame the ride passes its marker: the camera, the level
 * time and the drawn parts of the enemies in view with their world matrices. Nothing is rendered then: `RidePhoto`
 * develops it once the run has ended.
 */
export const photoPose = {
  taken: false,
  /** How long writing it took, ms. */
  ms: 0,
  levelTime: 0,
  fov: 0,
  camera: new THREE.Matrix4(),
  count: 0,
  parts: new Array<THREE.Object3D | null>(PHOTO_MAX_PARTS).fill(null),
  matrices: new Float32Array(PHOTO_MAX_PARTS * 16),
}

/** The name `EnemyBase` gives each enemy's root group: what the photo looks through for parts in view. */
export const PHOTO_SUBJECT = 'enemy'

const frustum = new THREE.Frustum()
const viewProjection = new THREE.Matrix4()

/** Keeps a mesh in view (enemies are drawn only with meshes), its world matrix as it was drawn. */
function keepPart(o: THREE.Object3D): void {
  const n = photoPose.count
  if (n >= PHOTO_MAX_PARTS || !(o as THREE.Mesh).isMesh || (o.frustumCulled && !frustum.intersectsObject(o))) return
  photoPose.parts[n] = o
  o.matrixWorld.toArray(photoPose.matrices, n * 16)
  photoPose.count = n + 1
}

function keepSubject(o: THREE.Object3D): void {
  if (o.name === PHOTO_SUBJECT) o.traverseVisible(keepPart)
}

/** Writes the photo's moment from the frame just drawn of `scene` through `camera`. */
export function recordPhotoPose(scene: THREE.Scene, camera: THREE.PerspectiveCamera, levelTime: number): void {
  const started = performance.now()
  viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  frustum.setFromProjectionMatrix(viewProjection)
  photoPose.count = 0
  scene.traverseVisible(keepSubject)
  photoPose.camera.copy(camera.matrixWorld)
  photoPose.fov = camera.fov
  photoPose.levelTime = levelTime
  photoPose.taken = true
  photoPose.ms = performance.now() - started
}

/** A new run (or the level gone): no photo moment, and no part kept alive by it. */
export function resetPhotoPose(): void {
  photoPose.taken = false
  photoPose.count = 0
  photoPose.parts.fill(null)
}
