import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { inScene, PHOTO_SUBJECT, photoPose, recordPhotoPose, resetPhotoPose } from './ridePhotoPose.hot'

function rig() {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000)
  camera.position.set(0, 0, 10)
  camera.updateMatrixWorld()
  const enemy = new THREE.Group()
  enemy.name = PHOTO_SUBJECT
  const feathers = new THREE.MeshBasicMaterial()
  const body = new THREE.Mesh(new THREE.BoxGeometry(), feathers)
  enemy.add(body)
  scene.add(enemy)
  scene.updateMatrixWorld()
  return { scene, camera, enemy, body, feathers }
}

describe('recordPhotoPose (#701)', () => {
  it('keeps each part in view with its enemy and the material it was drawn with at the marker', () => {
    const { scene, camera, enemy, body, feathers } = rig()
    recordPhotoPose(scene, camera, 12)
    expect(photoPose.count).toBe(1)
    expect(photoPose.parts[0]).toBe(body)
    expect(photoPose.subjects[0]).toBe(enemy)
    // A hit flash swapped in after the marker doesn't reach the photo.
    body.material = new THREE.MeshBasicMaterial({ color: 'white' })
    expect(photoPose.materials[0]).toBe(feathers)
    resetPhotoPose()
    expect(photoPose.parts[0]).toBeNull()
    expect(photoPose.materials[0]).toBeNull()
    expect(photoPose.subjects[0]).toBeNull()
  })

  it('visits each visible object once, and each part of an enemy once more (#2610)', () => {
    const { scene, camera, enemy, body } = rig()
    const scenery = new THREE.Group()
    for (let i = 0; i < 20; i++) scenery.add(new THREE.Object3D())
    const hidden = new THREE.Group()
    hidden.visible = false
    hidden.add(new THREE.Object3D())
    scene.add(scenery, hidden)
    body.add(new THREE.Object3D())
    const count = (root: THREE.Object3D) => {
      let n = 0
      root.traverseVisible(() => n++)
      return n
    }
    const once = count(scene) + count(enemy)
    recordPhotoPose(scene, camera, 12)
    expect(photoPose.visits).toBe(once)
    // Each write counts its own visits, not the last one's too.
    recordPhotoPose(scene, camera, 13)
    expect(photoPose.visits).toBe(once)
    resetPhotoPose()
  })

  it('tells an enemy that has left the scene (unmounted, its materials disposed) from one still in it', () => {
    const { scene, camera, enemy } = rig()
    recordPhotoPose(scene, camera, 12)
    expect(inScene(photoPose.subjects[0], scene)).toBe(true)
    scene.remove(enemy)
    expect(inScene(photoPose.subjects[0], scene)).toBe(false)
    expect(inScene(null, scene)).toBe(false)
    resetPhotoPose()
  })
})
