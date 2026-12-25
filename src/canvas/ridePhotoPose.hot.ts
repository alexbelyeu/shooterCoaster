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
  /** Scene objects and enemy parts writing it visited: its cost, whatever else the machine runs (#2610). */
  visits: 0,
  levelTime: 0,
  fov: 0,
  camera: new THREE.Matrix4(),
  count: 0,
  parts: new Array<THREE.Mesh | null>(PHOTO_MAX_PARTS).fill(null),
  /** Each part's material as it was drawn at the marker (not a hit flash swapped in later). */
  materials: new Array<THREE.Material | THREE.Material[] | null>(PHOTO_MAX_PARTS).fill(null),
  /** Each part's enemy root: a part whose enemy has left the scene since (unmounted, its materials disposed) isn't drawn. */
  subjects: new Array<THREE.Object3D | null>(PHOTO_MAX_PARTS).fill(null),
  matrices: new Float32Array(PHOTO_MAX_PARTS * 16),
}

/** The name `EnemyBase` gives each enemy's root group: what the photo looks through for parts in view. */
export const PHOTO_SUBJECT = 'enemy'

const frustum = new THREE.Frustum()
const viewProjection = new THREE.Matrix4()
/** The enemy root whose parts `keepPart` is visiting. */
let subject: THREE.Object3D | null = null

/** Keeps a mesh in view (enemies are drawn only with meshes): its material, enemy and world matrix as it was drawn. */
function keepPart(o: THREE.Object3D): void {
  photoPose.visits++
  const n = photoPose.count
  if (n >= PHOTO_MAX_PARTS || !(o as THREE.Mesh).isMesh || (o.frustumCulled && !frustum.intersectsObject(o))) return
  const mesh = o as THREE.Mesh
  photoPose.parts[n] = mesh
  photoPose.materials[n] = mesh.material
  photoPose.subjects[n] = subject
  o.matrixWorld.toArray(photoPose.matrices, n * 16)
  photoPose.count = n + 1
}

function keepSubject(o: THREE.Object3D): void {
  photoPose.visits++
  if (o.name !== PHOTO_SUBJECT) return
  subject = o
  o.traverseVisible(keepPart)
  subject = null
}

/**
 * Whether `o` is still in `scene`: an enemy unmounted after the marker has been taken out of it, and its materials
 * disposed with it (`FlapBird`'s feathers, …), so its kept parts must not be drawn again.
 */
export function inScene(o: THREE.Object3D | null, scene: THREE.Object3D): boolean {
  for (let p = o; p; p = p.parent) if (p === scene) return true
  return false
}

/** Writes the photo's moment from the frame just drawn of `scene` through `camera`. */
export function recordPhotoPose(scene: THREE.Scene, camera: THREE.PerspectiveCamera, levelTime: number): void {
  viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  frustum.setFromProjectionMatrix(viewProjection)
  photoPose.count = 0
  photoPose.visits = 0
  scene.traverseVisible(keepSubject)
  photoPose.camera.copy(camera.matrixWorld)
  photoPose.fov = camera.fov
  photoPose.levelTime = levelTime
  photoPose.taken = true
}

/** A new run (or the level gone): no photo moment, and no part kept alive by it. */
export function resetPhotoPose(): void {
  photoPose.taken = false
  photoPose.count = 0
  photoPose.parts.fill(null)
  photoPose.materials.fill(null)
  photoPose.subjects.fill(null)
}
