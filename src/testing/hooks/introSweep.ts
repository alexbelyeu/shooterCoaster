/** The intro tour checked along its whole path against the scene as drawn (#2810, `tourSweep.ts`). */
import { tourPose } from '@/track/introCamera.hot'
import * as THREE from 'three'
import { e2eTour } from '../e2eState'
import { type SweepPoint, type TourSweep, sweepTour } from '../tourSweep'
import { probe } from './shared'
import { occludersFor } from './sight'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * The intro tour's flight, up to where it settles onto the seat, against the scene as it stands now (hold the level at its start): what it comes near
     * within `near` units (default 60), flies through and has its view filled by. Null with no tour built. Takes a second or so.
     */
    introSweep: (near?: number) => TourSweep | null
  }
}

/** How far off (world units) things are looked at, and how close one has to be to fill the view: down a city street the towers either side fill it from 50. */
const NEAR = 60
const FILLS = 40
/** Points along the tour: at its top speed under 8 units × trackScale apart. */
const STEPS = 600
/** The sweep ends under the station's awning: past here the camera only settles onto the seat, among the car's own deck and rails. */
const SWEEP_TO = 0.95
const GROUND = new Set(['terrain', 'contact-shadows'])
/** What the camera lands among. The support towers (`track-towers`) are left to count as scenery: one filling the view is a fault. */
const RIDE = new Set(['ride-structures', 'track', 'tunnel', 'tunnel-glass'])

export default defineHook({
  install: () => ({
    introSweep: (near = NEAR) => {
      const { camera, scene } = probe
      const tour = e2eTour.current
      if (!tour || !scene || !(camera instanceof THREE.PerspectiveCamera)) return null
      const points: SweepPoint[] = Array.from({ length: Math.floor(STEPS * SWEEP_TO) + 1 }, (_, i) => {
        const point = { progress: i / STEPS, at: new THREE.Vector3(), dir: new THREE.Vector3() }
        tourPose(tour, point.progress, tour.seat, e2eTour.seatDir, point.at, point.dir)
        return point
      })
      return sweepTour(points, occludersFor(scene, camera).setPiece, { near, fills: Math.min(near, FILLS), fov: camera.fov, aspect: camera.aspect, ground: GROUND, ride: RIDE })
    },
  }),
})
