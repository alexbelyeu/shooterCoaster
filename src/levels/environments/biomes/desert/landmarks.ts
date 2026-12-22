import { ARCH_REACH, type ArchConfig, PYRAMID_LAYER_HEIGHT, PYRAMID_REACH } from '../../landmarkDimensions'

/** Fixed desert landmarks, shared by Features (to draw them) and the layout (to keep clear of them). */

export const ARCHES: readonly ArchConfig[] = [
  { x: 1200, y: 0, z: -400, yaw: 0.3, scale: 1.0 },
  { x: -1000, y: 0, z: 800, yaw: 1.5, scale: 0.85 },
  { x: 600, y: 0, z: 1400, yaw: 2.8, scale: 1.15 },
  { x: -1400, y: 0, z: -600, yaw: 4.2, scale: 0.9 },
]

/** The Pyramid, turned (`yaw`) to face the middle of the level square on, where the ride (#864) comes at its doorway from. */
export const PYRAMID = { x: 2000, z: -1600, yaw: Math.atan2(1600, 2000) }

/** The passage through the Pyramid's tier `layer` (#864): `width` wide, `height` over the tier below's top, along its centre. */
export const PYRAMID_PASSAGE = { layer: 1, width: 70, height: 60 } as const
/** The passage's floor (the top of the tier below), over the Pyramid's base. */
export const PYRAMID_PASSAGE_FLOOR = PYRAMID_PASSAGE.layer * PYRAMID_LAYER_HEIGHT

/** The ride's frame (#864): +x from the middle of the level toward the Pyramid, turned `PYRAMID.yaw` about y into the world. */
export const RIDE_FRAME = { cos: Math.cos(PYRAMID.yaw), sin: Math.sin(PYRAMID.yaw), pyramidX: Math.hypot(PYRAMID.x, PYRAMID.z) } as const

/** World XZ of a point in the ride's frame (as three.js turns a group by `rotation.y = yaw`). */
export function rideFrameToWorld<P extends { x: number; z: number }>(p: P): P {
  return { ...p, x: p.x * RIDE_FRAME.cos + p.z * RIDE_FRAME.sin, z: -p.x * RIDE_FRAME.sin + p.z * RIDE_FRAME.cos }
}

/** The canyon the ride jumps (#864), in the ride's frame: mesas `halfGap` either side of the flight, their talus ~40 clear. */
export const CANYON = { x: 1793, z: 600, halfGap: 190 } as const
/** The canyon's two mesas, in the world. */
export const CANYON_MESAS: readonly { x: number; z: number }[] = [-1, 1].map((side) =>
  rideFrameToWorld({ x: CANYON.x, z: CANYON.z + side * CANYON.halfGap }),
)

/** Circles (XZ) that mesas and dust devils stay out of. */
export const LANDMARK_FOOTPRINTS: readonly { x: number; z: number; r: number }[] = [
  { x: PYRAMID.x, z: PYRAMID.z, r: PYRAMID_REACH },
  ...ARCHES.map((a) => ({ x: a.x, z: a.z, r: ARCH_REACH * a.scale })),
]
