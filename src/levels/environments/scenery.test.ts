import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { MOVE_SECONDS, movePose, type MovePose } from '@/combat/scenery.hot'
import { shippedLevel } from '@/levels/shippedLevels'
import { BASE_VERTICAL_FOV, fovForAspect } from '@/track/cameraFov.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE } from '@/track/ridePhysics.hot'
import { createSeatPose, seatPose } from '@/track/seatPose.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { scenery as arctic } from './biomes/arctic/scenery'
import { scenery as desert } from './biomes/desert/scenery'
import { scenery as gym } from './biomes/gym/scenery'
import { scenery as jungle } from './biomes/jungle/scenery'
import { scenery as mine } from './biomes/mine/scenery'
import { scenery as ocean } from './biomes/ocean/scenery'
import { scenery as park } from './biomes/themePark/scenery'
import { scenery as city } from './biomes/city/scenery'
import { scenery as sky } from './biomes/sky/scenery'
import { scenery as volcanic } from './biomes/volcanic/scenery'
import type { WorldScenery } from './shared/Scenery'

/** Nearer than this it is past, further than that too small to aim at. */
const RANGE = [30, 320] as const
/** The view's middle, clear of the HUD's edges. */
const FRAMED = { side: 0.85, top: 0.75, bottom: -0.55 }
const ASPECTS = [960 / 540, 390 / 844]
const RIDE_SECONDS = 58

describe.each([['level1', park], ['level2', desert], ['level3', ocean], ['level4', arctic], ['level5', volcanic], ['level6', gym], ['level7', city], ['level8', jungle], ['level9', sky], ['level10', mine]] as const)('%s scenery (#2688)', (id, { pieces }) => {
  const { track } = shippedLevel(id)
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const { trackScale, eyeHeight } = getTrackDimensions(track)
  const seat = createSeatPose()
  const views = Array.from(rideProfile(table, rideModel(track, table), RIDE_SECONDS), (d) => {
    seatPose(curve, table, tAtDistance(table, d % table.length), trackScale, eyeHeight, seat, track.mechanics)
    return { eye: seat.eye.clone(), clips: ASPECTS.map((aspect) => {
      const cam = new THREE.PerspectiveCamera(fovForAspect(BASE_VERTICAL_FOV, aspect), aspect, 1, 9000)
      cam.position.copy(seat.eye)
      cam.up.copy(seat.up)
      cam.lookAt(seat.eye.clone().add(seat.look))
      cam.updateMatrixWorld()
      return cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse)
    }) }
  })

  it('has at least four pieces and three reactions', () => {
    expect(pieces.length).toBeGreaterThanOrEqual(4)
    expect(new Set(pieces.map((p) => p.move)).size).toBeGreaterThanOrEqual(3)
  })

  it.each(pieces.map((p) => [`${p.move} at ${p.at}`, p] as const))('%s comes within easy range for 1.5 s on both screens, clear of the rider', (_, piece) => {
    const at = new THREE.Vector3(...piece.at)
    const v = new THREE.Vector3()
    const seen = views.filter(({ eye, clips }) => {
      const d = eye.distanceTo(at)
      return d > RANGE[0] && d < RANGE[1] && clips.every((m) => {
        v.copy(at).applyMatrix4(m)
        return Math.abs(v.z) < 1 && Math.abs(v.x) < FRAMED.side && v.y < FRAMED.top && v.y > FRAMED.bottom
      })
    })
    expect(seen.length / PROFILE_RATE).toBeGreaterThanOrEqual(1.5)
    expect(Math.min(...views.map(({ eye }) => eye.distanceTo(at)))).toBeGreaterThan(piece.r + 8)
  })
})

describe('a dropped piece (#2758)', () => {
  const worlds = import.meta.glob<WorldScenery>('./biomes/*/scenery.ts', { import: 'scenery', eager: true })
  const drops = Object.entries(worlds).flatMap(([file, { pieces }]) =>
    pieces.filter((p) => p.move === 'drop').map((p) => [file, p] as const))

  it('is in some world', () => expect(drops).not.toEqual([]))

  it.each(drops)('%s swings its free end down', (_, { pivot: [px, py] = [0, 0], blocks }) => {
    const { rz } = movePose('drop', MOVE_SECONDS, {} as MovePose)
    const arms = blocks.filter(([, , , , , , , part]) => part === 1).map(([, , , , x, y]) => [x - px, y - py])
    const [dx, dy] = arms.reduce((a, b) => (Math.abs(b[0]) > Math.abs(a[0]) ? b : a))
    expect(dx * Math.sin(rz) + dy * Math.cos(rz)).toBeLessThan(dy)
  })
})
