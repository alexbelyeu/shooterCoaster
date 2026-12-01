import { useEffect, useRef } from 'react'
import { addAfterEffect, useFrame, useThree, type RootState } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '@/store/useGameStore'
import { clearRidePhoto, setRidePhoto } from '@/store/ridePhoto'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT, tAtDistance } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { passedPhoto, photoSize } from '@/track/photoMarker'
import { sfx } from '@/audio/sfx'
import { gameTime } from '@/core/gameClock'
import { PHOTO_SUBJECT, inScene, photoPose, recordPhotoPose, resetPhotoPose } from './ridePhotoPose.hot'
import { renderComposer } from './post/composerTargets'

/** The JPEG's quality: a souvenir, still small (~100–200 KB at 1280 px). */
const PHOTO_QUALITY = 0.9
/** Results frames before the photo is developed: the screen's first frames are its own. */
const DEVELOP_AFTER_FRAMES = 3

/** The camera's flash: white over the whole screen, gone in a third of a second (dimmer with reduced motion, in CSS). */
function flash() {
  const el = document.createElement('div')
  el.className = 'photo-flash'
  el.onanimationstart = () => {
    if (window.__SC_TEST__) window.__SC_TEST__.ridePhoto.flashed = true
  }
  el.onanimationend = () => el.remove()
  document.body.append(el)
}

interface RideState {
  runId: number
  /** Arc distance on the last frame. */
  last: number
  /** Passed this frame: the pose is written once it has rendered. */
  due: boolean
}

/**
 * The on-ride photo (#701). At the marker, once a run, the ride only writes the moment (`recordPhotoPose`: the camera,
 * the level time, the enemies' parts in view) and flashes; the photo is drawn behind the results (`DevelopPhoto`).
 */
export default function RidePhoto({ table, at }: { table: ArcTable; at: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const scene = useThree((s) => s.scene)
  const state = useRef<RideState>({ runId: -1, last: 0, due: false })
  const develop = useGameStore((s) => s.phase === 'results')

  useEffect(() => {
    const testApi = window.__SC_TEST__
    if (testApi) testApi.ridePhoto.at = tAtDistance(table, at)
    return () => {
      darkroom.frames = 0
      resetPhotoPose()
      clearRidePhoto()
    }
  }, [table, at])

  useFrame(() => {
    const s = state.current
    const { runId, phase } = useGameStore.getState()
    const dist = distanceAtT(table, rideProgress())
    if (runId !== s.runId) {
      // A new run: no photo moment yet, the last photo dropped.
      s.runId = runId
      s.due = false
      s.last = dist
      darkroom.frames = 0
      resetPhotoPose()
      clearRidePhoto()
    }
    if (!photoPose.taken && phase === 'playing' && passedPhoto(s.last, dist, at, table.length)) s.due = true
    s.last = dist
  })

  // After the frame has rendered, so the parts' world matrices are the ones drawn.
  useEffect(
    () =>
      addAfterEffect(() => {
        const s = state.current
        if (!s.due) return
        s.due = false
        recordPhotoPose(scene, camera, gameTime())
        sfx().shutter()
        flash()
      }),
    [scene, camera],
  )

  return develop ? <DevelopPhoto /> : null
}

/** The results camera's pose while the photo is drawn. */
const resultsPose = new THREE.Matrix4()
let resultsFov = 0

function aim(cam: THREE.PerspectiveCamera, pose: THREE.Matrix4, fov: number) {
  pose.decompose(cam.position, cam.quaternion, cam.scale)
  cam.fov = fov
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}

/**
 * The enemies as they were at the marker: each kept part copied (sharing its geometry) with its material and world
 * matrix of that moment. Parts of an enemy that has left the scene since are skipped: their materials are disposed.
 */
function standIns(scene: THREE.Scene): THREE.Group {
  const group = new THREE.Group()
  for (let i = 0; i < photoPose.count; i++) {
    const part = photoPose.parts[i]
    const material = photoPose.materials[i]
    if (!part || !material || !inScene(photoPose.subjects[i], scene)) continue
    const copy = part.clone(false)
    copy.material = material
    copy.matrixAutoUpdate = false
    copy.matrix.fromArray(photoPose.matrices, i * 16)
    group.add(copy)
  }
  return group
}

/** Results frames seen; the stand-ins and the live enemies they hide while the photo is drawn (priority 0.5 to 2). */
const darkroom = { frames: 0, standIns: null as THREE.Group | null, hidden: [] as THREE.Object3D[] }

/** Before the composer's render: the camera back at the marker, the live enemies hidden and the stand-ins in. */
function stage({ camera, scene }: RootState) {
  const d = darkroom
  const cam = camera as THREE.PerspectiveCamera
  resultsPose.compose(cam.position, cam.quaternion, cam.scale)
  resultsFov = cam.fov
  aim(cam, photoPose.camera, photoPose.fov)
  d.standIns = standIns(scene)
  scene.traverseVisible((o) => {
    if (o.name === PHOTO_SUBJECT) d.hidden.push(o)
  })
  for (const o of d.hidden) o.visible = false
  scene.add(d.standIns)
}

/** After it: the frame copied down to the photo's size, everything put back and the frame drawn again as it should be. */
function develop({ camera, scene, gl }: RootState) {
  const d = darkroom
  const { width, height } = photoSize(gl.domElement.width, gl.domElement.height)
  const print = document.createElement('canvas')
  print.width = width
  print.height = height
  // The drawing buffer still holds the composer's frame (no `preserveDrawingBuffer`): read it in this same task.
  print.getContext('2d')?.drawImage(gl.domElement, 0, 0, width, height)
  aim(camera as THREE.PerspectiveCamera, resultsPose, resultsFov)
  for (const o of d.hidden) o.visible = true
  d.hidden = []
  d.standIns?.removeFromParent()
  d.standIns = null
  if (!renderComposer()) gl.render(scene, camera)
  const { runId } = useGameStore.getState()
  // Still this run's moment when the JPEG lands: leaving the level or a new run resets the pose and drops the photo.
  const still = () => photoPose.taken && useGameStore.getState().runId === runId
  print.toBlob((blob) => blob && still() && setRidePhoto(runId, blob, width, height), 'image/jpeg', PHOTO_QUALITY)
}

/**
 * Develops the run's photo behind the results (#701): on one frame the scene is drawn through the marker's camera with
 * the enemies as they were, by the composer, so the photo has the ride's grade and bloom; that frame is copied down to
 * the photo's size and drawn again from the results camera before it reaches the screen. No frame gate applies here.
 */
function DevelopPhoto() {
  // After the results camera (priority 0), before the composer's render (priority 1).
  useFrame((root) => {
    if (photoPose.taken && ++darkroom.frames === DEVELOP_AFTER_FRAMES) stage(root)
  }, 0.5)

  useFrame((root) => {
    if (darkroom.standIns) develop(root)
  }, 2)

  return null
}
