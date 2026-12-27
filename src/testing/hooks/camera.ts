/** The camera: shake, weight, pose, projection, the intro shot, the ride photo and the kill cam. */
import { killCamStats } from '@/canvas/killCam'
import { photoPose } from '@/canvas/ridePhotoPose.hot'
import { INTRO_HANDOFF_SECONDS, INTRO_SECONDS } from '@/core/introShot'
import { useGameStore } from '@/store/useGameStore'
import { MAX_FOV_KICK_DEG } from '@/track/cameraFov.hot'
import { RIG_MAX_PITCH_DEG, RIG_MAX_ROLL_DEG } from '@/track/cameraRig.hot'
import { STREAK_SPEED_THRESHOLD } from '@/track/windStreaks'
import * as THREE from 'three'
import { probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Active camera's world position and unit view direction (title fly-by check), and `roll`: how far its horizon
     *  tilts (degrees, the view's right vector off the ground plane; 0 with Reduced camera motion, #1823). */
    cameraPose: () => { position: [number, number, number]; forward: [number, number, number]; roll: number } | null
    /** Linear RGBA of the scene's Points `name`'s first point drawn over opaque grey with its centre on a 1x1 float target's pixel centre (#344). */
    pointCentreColour: (name: string) => [number, number, number, number] | null
    /** Camera translation off the track pose this frame, and the max seen.
     *  Feedback is rotation-only (issue #65), so this must stay exactly 0. */
    cameraTranslation: { current: number; max: number }
    /** Kill / world-event trauma camera rotation this frame and the max seen (largest of
     *  pitch / yaw / roll, degrees). Kill trauma decays to 0 within 250 ms. */
    cameraTrauma: { current: number; max: number }
    /** Coaster camera weight (#123) applied this frame and the max seen since load:
     *  bank and pitch (degrees, signed; maxima are absolute), the speed + drop FOV widening,
     *  the smoothed ride speed (0–1), the wind-streak opacity (#27) and the caps from the source constants (degrees; `streakSpeed` is the speed the streaks start at).
     *  Ride feel (#697): the launch shove, drop dip, airtime float and chain lift (0–1, before Screen shake), the rail
     *  rumble (degrees, after it), and the peak of each since load (`feelMax`). */
    cameraWeight: {
      roll: number; pitch: number; fovKick: number; maxRoll: number; maxPitch: number; maxFovKick: number
      /** The seat's tilt this frame (degrees off world-up: the rails' bank, 180 upside down; #1823). */
      seatTilt: number
      speed: number; streaks: number; maxStreaks: number
      /** The fastest frame since the smoke last reset it (#1929): its speed, streak opacity and roll, read in the page so a
       *  slow runner's sparse polls can't step over a short top-speed stretch. */
      peak: { speed: number; streaks: number; roll: number }
      caps: { roll: number; pitch: number; fovKick: number; streakSpeed: number }
      feel: RideFeel
      feelMax: RideFeel
    }
    /** Pins the intro's tour (#328, #675) at this progress (0 = the reveal, 1 = the seat) in any phase short of the results, until set back to null. */
    introAt: number | null
    /** The coaster camera's shot (#328): riding, the intro's tour or the results orbit. The tour's progress (0–1),
     *  height over the seat, distance and look angle (degrees) off the seat's pose, angle off the landmark and height over
     *  the ground; `marks` the progress of its four shots (#675); `goOffset` is the tour's distance off the seat on its
     *  last frame (GO); `seconds` how long the last intro ran before it handed over to the countdown (#674) and
     *  `skipped` whether a tap or key ended it; `length` is `INTRO_SECONDS`, the tour's fixed length, and `handoff`
     *  `INTRO_HANDOFF_SECONDS`, when Ready comes up (the countdown plays over its last `COUNTDOWN_LEAD_SECONDS`). */
    intro: {
      mode: 'ride' | 'tour' | 'orbit'
      length: number
      handoff: number
      progress: number; height: number; seatOffset: number; seatAngle: number; anchorAngle: number; clearance: number
      marks: { reveal: number; landmark: number; track: number; landing: number } | null
      goOffset: number | null
      orbitSeconds: number
      seconds: number | null
      skipped: boolean
    }
    /** Photo mode's orbit (#828), written by `track/PhotoCamera` each frame while it is on: radians, world units, the
     *  camera's distance from the pivot (the seat's eye at the pause) and its height over the terrain. */
    photo: { on: boolean; yaw: number; pitch: number; radius: number; offset: number; clearance: number }
    /** The on-ride photo (#701), set by `RidePhoto`: its marker as a track fraction (`at`); whether this run's moment is
     *  taken, the enemy parts it kept and the objects writing it visited (`visits`); once developed behind the results, its size and
     *  its JPEG's bytes. All but `at` and `flashed` read `photoPose` and the photo's store. */
    ridePhoto: {
      at: number | null; readonly taken: boolean; readonly parts: number; readonly visits: number
      readonly width: number; readonly height: number; readonly bytes: number | null
      /** The flash started its animation (set by `RidePhoto`; the smoke clears it). */
      flashed: boolean
    }
    /** The kill-cam (#1309): this run's clip once its boss is down (frames, the kill's index, the frame's size) and the
     *  capture's cost since the page loaded (frames drawn into the ring, their mean ms). */
    killCam: {
      readonly frames: number; readonly killIndex: number | null; readonly width: number
      readonly captures: number; readonly captureMs: number
    }
    // ── View / aspect (issue #66) ──
    /** Active camera projection vs the canvas's on-screen box (squash checks). */
    view: () => E2EView | null
  }
}

export interface RideFeel {
  launch: number
  dip: number
  airtime: number
  lift: number
  rumble: number
}

export interface E2EView {
  /** `camera.aspect` of the active (gameplay) camera; null if not perspective. */
  cameraAspect: number | null
  /** Width / height of the canvas element as laid out on screen (CSS px). */
  canvasAspect: number
  canvasWidth: number
  canvasHeight: number
  /** Drawing-buffer size in device pixels and the renderer's pixel ratio. */
  bufferWidth: number
  bufferHeight: number
  dpr: number
  /** Vertical and horizontal field of view in degrees. */
  fov: number | null
  hFov: number | null
}

const _poseDir = new THREE.Vector3()
const _posePos = new THREE.Vector3()
const _poseRight = new THREE.Vector3()

function readCameraPose() {
  const cam = probe.camera
  if (!cam) return null
  cam.getWorldDirection(_poseDir)
  const p = cam.getWorldPosition(_posePos)
  const right = _poseRight.set(1, 0, 0).transformDirection(cam.matrixWorld)
  return {
    position: [p.x, p.y, p.z] as [number, number, number], forward: [_poseDir.x, _poseDir.y, _poseDir.z] as [number, number, number],
    roll: (Math.asin(Math.min(Math.max(right.y, -1), 1)) * 180) / Math.PI,
  }
}

function pointCentreColour(name: string): [number, number, number, number] | null {
  const gl = probe.gl
  const source = probe.scene?.getObjectByName(name)
  if (!gl || !(source instanceof THREE.Points)) return null
  // The first vertex's attributes, at the origin
  const geometry = new THREE.BufferGeometry()
  const attributes = source.geometry.attributes as Record<string, THREE.BufferAttribute>
  for (const [key, attr] of Object.entries(attributes)) {
    const values = new Float32Array(attr.itemSize)
    if (key !== 'position') for (let c = 0; c < attr.itemSize; c++) values[c] = attr.getComponent(0, c)
    geometry.setAttribute(key, new THREE.BufferAttribute(values, attr.itemSize))
  }
  const scene = new THREE.Scene()
  scene.add(new THREE.Points(geometry, source.material))
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 100)
  camera.position.set(0, 0, 10)
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType })
  const prevTarget = gl.getRenderTarget()
  const prevClear = gl.getClearColor(new THREE.Color())
  const prevAlpha = gl.getClearAlpha()
  gl.setRenderTarget(target)
  gl.setClearColor(0x808080, 1)
  gl.clear()
  gl.render(scene, camera)
  const px = new Float32Array(4)
  gl.readRenderTargetPixels(target, 0, 0, 1, 1, px)
  gl.setRenderTarget(prevTarget)
  gl.setClearColor(prevClear, prevAlpha)
  target.dispose()
  geometry.dispose()
  return [px[0], px[1], px[2], px[3]]
}

function readView(): E2EView | null {
  const cam = probe.camera
  const canvas = probe.canvas
  if (!cam || !canvas) return null
  const r = canvas.getBoundingClientRect()
  const persp = cam instanceof THREE.PerspectiveCamera ? cam : null
  const hFov = persp
    ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2) * persp.aspect))
    : null
  return {
    cameraAspect: persp ? persp.aspect : null,
    canvasAspect: r.height > 0 ? r.width / r.height : 0,
    canvasWidth: r.width,
    canvasHeight: r.height,
    bufferWidth: canvas.width,
    bufferHeight: canvas.height,
    dpr: probe.dpr,
    fov: persp ? persp.fov : null,
    hFov,
  }
}

export default defineHook({
  install: () => ({
    cameraPose: readCameraPose,
    pointCentreColour,
    cameraTranslation: { current: 0, max: 0 },
    cameraTrauma: { current: 0, max: 0 },
    cameraWeight: {
      roll: 0, pitch: 0, fovKick: 0, maxRoll: 0, maxPitch: 0, maxFovKick: 0, seatTilt: 0, speed: 0, streaks: 0, maxStreaks: 0,
      peak: { speed: 0, streaks: 0, roll: 0 },
      feel: { launch: 0, dip: 0, airtime: 0, lift: 0, rumble: 0 },
      feelMax: { launch: 0, dip: 0, airtime: 0, lift: 0, rumble: 0 },
      caps: { roll: RIG_MAX_ROLL_DEG, pitch: RIG_MAX_PITCH_DEG, fovKick: MAX_FOV_KICK_DEG, streakSpeed: STREAK_SPEED_THRESHOLD },
    },
    introAt: null,
    intro: { mode: 'ride', length: INTRO_SECONDS, handoff: INTRO_HANDOFF_SECONDS, progress: 0, height: 0, seatOffset: 0, seatAngle: 0, anchorAngle: 0, clearance: 0, marks: null, goOffset: null, orbitSeconds: 0, seconds: null, skipped: false },
    photo: { on: false, yaw: 0, pitch: 0, radius: 0, offset: 0, clearance: 0 },
    ridePhoto: {
      at: null,
      flashed: false,
      get taken() { return photoPose.taken },
      get parts() { return photoPose.count },
      get visits() { return photoPose.visits },
      get width() { return useGameStore.getState().ridePhoto?.width ?? 0 },
      get height() { return useGameStore.getState().ridePhoto?.height ?? 0 },
      get bytes() { return useGameStore.getState().ridePhoto?.blob.size ?? null },
    },
    killCam: {
      get frames() { return useGameStore.getState().killCam?.frames.length ?? 0 },
      get killIndex() { return useGameStore.getState().killCam?.killIndex ?? null },
      get width() { return useGameStore.getState().killCam?.width ?? 0 },
      get captures() { return killCamStats.captures },
      get clipDraws() { return killCamStats.clipDraws },
      get captureMs() { return killCamStats.captures ? killCamStats.ms / killCamStats.captures : 0 },
    },
    view: readView,
  }),
})
