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
